"""Public profile fields are opt-in. Writes always use the authenticated owner."""

import base64
import binascii
from datetime import timedelta
from uuid import UUID
from io import BytesIO
from urllib.parse import urlsplit
from PIL import Image, ImageOps, UnidentifiedImageError
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .models import (
    Profile,
    Follow,
    RecipeLike,
    RecipeComment,
    SharedRecipe,
    Photo,
    Workspace,
)
from .photos import store_photo


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["display_name", "bio", "avatar", "instagram", "website", "is_public"]

    def validate_instagram(self, value):
        if value:
            parsed = urlsplit(value)
            if (
                parsed.scheme != "https"
                or parsed.hostname not in {"instagram.com", "www.instagram.com"}
                or parsed.username
                or parsed.password
            ):
                raise serializers.ValidationError(
                    "Use an HTTPS instagram.com profile link."
                )
        return value

    def validate_website(self, value):
        if value:
            parsed = urlsplit(value)
            if parsed.scheme != "https" or parsed.username or parsed.password:
                raise serializers.ValidationError("Use a public HTTPS website link.")
        return value

    def validate_avatar(self, value):
        if not value:
            return ""
        if value.startswith("/media/photos/"):
            request = self.context.get("request")
            try:
                identifier = UUID(value.rstrip("/").split("/")[-1])
                if (
                    request
                    and Photo.objects.filter(
                        pk=identifier, owner=request.user, kind="avatar"
                    ).exists()
                ):
                    return value
            except (ValueError, serializers.ValidationError):
                pass
            raise serializers.ValidationError("Choose your own profile photo.")
        try:
            header, encoded = value.split(",", 1)
            if (
                header
                not in {
                    "data:image/jpeg;base64",
                    "data:image/png;base64",
                    "data:image/webp;base64",
                }
                or len(encoded) > 2800000
            ):
                raise ValueError
            raw = base64.b64decode(encoded, validate=True)
            if len(raw) > 2 * 1024 * 1024:
                raise ValueError
            with Image.open(BytesIO(raw)) as picture:
                if (
                    picture.format not in {"JPEG", "PNG", "WEBP"}
                    or picture.width > 4096
                    or picture.height > 4096
                    or picture.width * picture.height > 16000000
                ):
                    raise ValueError
                picture.load()
                picture = ImageOps.exif_transpose(picture)
                picture.thumbnail((256, 256))
                output = BytesIO()
                picture.convert("RGB").save(output, format="JPEG", quality=85)
                return "data:image/jpeg;base64," + base64.b64encode(
                    output.getvalue()
                ).decode("ascii")
        except (
            ValueError,
            binascii.Error,
            OSError,
            UnidentifiedImageError,
            Image.DecompressionBombError,
        ):
            raise serializers.ValidationError(
                "Choose a valid JPG, PNG or WebP photo under 2 MB and 4096 pixels per side."
            )


def author_data(user):
    profile = Profile.objects.filter(owner=user, is_public=True).first()
    return {
        "authorId": user.pk,
        "author": (
            profile.display_name if profile and profile.display_name else user.username
        ),
    }


def profile_data(profile, viewer):
    own = viewer.is_authenticated and viewer.pk == profile.owner_id
    visible = own or profile.is_public
    data = {
        "id": profile.owner_id,
        "username": profile.owner.username,
        "isOwner": own,
        "is_public": profile.is_public,
    }
    if not visible:
        return data
    data.update(ProfileSerializer(profile).data)
    data["followers"] = Follow.objects.filter(author=profile.owner).count()
    following_profiles = (
        Profile.objects.select_related("owner")
        .filter(
            is_public=True,
            owner__is_active=True,
            owner_id__in=Follow.objects.filter(follower=profile.owner).values(
                "author_id"
            ),
        )
        .order_by("owner__username")
    )
    data["following"] = following_profiles.count()
    data["isFollowing"] = (
        viewer.is_authenticated
        and Follow.objects.filter(follower=viewer, author=profile.owner).exists()
    )
    workspace = Workspace.objects.filter(owner=profile.owner).first()
    featured_id = workspace.settings.get("featuredRecipeId") if workspace else None
    featured = (
        SharedRecipe.objects.filter(owner=profile.owner, source_id=featured_id).first()
        if featured_id
        else None
    )
    data["featuredPublicationId"] = str(featured.pk) if featured else None
    data["followingCooks"] = [
        {
            "id": person.owner_id,
            "username": person.owner.username,
            "display_name": person.display_name,
            "avatar": person.avatar,
        }
        for person in following_profiles[:100]
    ]
    return data


@api_view(["GET", "PUT"])
def my_profile(request):
    profile, _ = Profile.objects.get_or_create(owner=request.user)
    if request.method == "PUT":
        serializer = ProfileSerializer(
            profile, data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        avatar = serializer.validated_data.get("avatar", "")
        if avatar.startswith("data:"):
            avatar = store_photo(
                request.user, base64.b64decode(avatar.split(",", 1)[1]), "avatar"
            )
            profile = serializer.save(avatar=avatar)
        else:
            profile = serializer.save()
    return Response(profile_data(profile, request.user))


@api_view(["GET"])
@permission_classes([AllowAny])
def public_profile(request, user_id):
    user = get_object_or_404(get_user_model(), pk=user_id, is_active=True)
    profile, _ = Profile.objects.get_or_create(owner=user)
    return Response(profile_data(profile, request.user))


@api_view(["GET"])
@permission_classes([AllowAny])
def search_profiles(request):
    query = request.query_params.get("q", "").strip()[:80]
    try:
        page = max(1, int(request.query_params.get("page", "1")))
    except ValueError:
        return Response({"detail": "Enter a valid page number."}, status=400)
    profiles = Profile.objects.select_related("owner").filter(
        is_public=True, owner__is_active=True
    )
    if query:
        profiles = profiles.filter(
            Q(owner__username__icontains=query) | Q(display_name__icontains=query)
        )
    else:
        profiles = profiles.none()
    profiles = profiles.order_by("owner__username")
    total = profiles.count()
    return Response(
        {
            "profiles": [
                {
                    "id": profile.owner_id,
                    "username": profile.owner.username,
                    "display_name": profile.display_name,
                    "avatar": profile.avatar,
                }
                for profile in profiles[(page - 1) * 24 : page * 24]
            ],
            "page": page,
            "pages": max(1, (total + 23) // 24),
            "total": total,
        }
    )


class FollowChoice(serializers.Serializer):
    following = serializers.BooleanField()


@api_view(["PUT"])
def follow_author(request, user_id):
    if user_id == request.user.pk:
        return Response({"detail": "You cannot follow yourself."}, status=400)
    profile = get_object_or_404(
        Profile.objects.select_related("owner"), owner_id=user_id, owner__is_active=True
    )
    choice = FollowChoice(data=request.data)
    choice.is_valid(raise_exception=True)
    if choice.validated_data["following"]:
        if not profile.is_public:
            return Response({"detail": "This profile is private."}, status=403)
        Follow.objects.get_or_create(follower=request.user, author=profile.owner)
    else:
        Follow.objects.filter(follower=request.user, author=profile.owner).delete()
    return Response(profile_data(profile, request.user))


class LikeChoice(serializers.Serializer):
    liked = serializers.BooleanField()


@api_view(["PUT"])
def like_recipe(request, recipe_id):
    recipe = get_object_or_404(SharedRecipe, pk=recipe_id)
    choice = LikeChoice(data=request.data)
    choice.is_valid(raise_exception=True)
    if choice.validated_data["liked"]:
        RecipeLike.objects.get_or_create(owner=request.user, recipe=recipe)
    else:
        RecipeLike.objects.filter(owner=request.user, recipe=recipe).delete()
    return Response(
        {
            "likes": recipe.likes.count(),
            "liked": recipe.likes.filter(owner=request.user).exists(),
        }
    )


class CommentInput(serializers.Serializer):
    text = serializers.CharField(
        max_length=1500, allow_blank=False, trim_whitespace=True
    )


def comment_data(comment, viewer):
    return {
        "id": comment.pk,
        **author_data(comment.owner),
        "text": comment.text,
        "createdAt": comment.created_at.isoformat(),
        "canDelete": viewer.is_authenticated
        and viewer.pk in {comment.owner_id, comment.recipe.owner_id},
    }


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def recipe_comments(request, recipe_id):
    recipe = get_object_or_404(SharedRecipe, pk=recipe_id)
    if request.method == "POST":
        if not request.user.is_authenticated:
            return Response({"detail": "Sign in to comment."}, status=403)
        serializer = CommentInput(data=request.data)
        serializer.is_valid(raise_exception=True)
        if (
            RecipeComment.objects.filter(
                owner=request.user, created_at__gte=timezone.now() - timedelta(hours=1)
            ).count()
            >= 20
        ):
            return Response(
                {
                    "detail": "You have reached the limit of 20 comments per hour. Please try later."
                },
                status=429,
            )
        comment = RecipeComment.objects.create(
            owner=request.user, recipe=recipe, **serializer.validated_data
        )
        return Response(comment_data(comment, request.user), status=201)
    try:
        page = min(100000, max(1, int(request.query_params.get("page", "1"))))
    except ValueError:
        return Response({"detail": "Enter a valid page number."}, status=400)
    comments = recipe.comments.select_related("owner", "recipe")
    return Response(
        {
            "comments": [
                comment_data(c, request.user)
                for c in comments[(page - 1) * 20 : page * 20]
            ],
            "total": comments.count(),
            "page": page,
        }
    )


@api_view(["DELETE"])
def delete_comment(request, comment_id):
    comment = get_object_or_404(
        RecipeComment.objects.filter(
            Q(owner=request.user) | Q(recipe__owner=request.user)
        ),
        pk=comment_id,
    )
    comment.delete()
    return Response(status=204)
