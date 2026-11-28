"""Validated photos with authenticated access until deliberately shared."""

from io import BytesIO
import json
from pathlib import Path
from uuid import UUID
from PIL import Image, ImageOps, UnidentifiedImageError
from django.http import HttpResponse, Http404
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes, parser_classes
from rest_framework.permissions import AllowAny
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework import serializers
from .models import Photo, Profile, Recipe, SharedRecipe, ImageAsset


def store_photo(owner, raw, kind="recipe"):
    if len(raw) > 2 * 1024 * 1024:
        raise serializers.ValidationError("Choose a photo under 2 MB.")
    try:
        with Image.open(BytesIO(raw)) as picture:
            if (
                picture.format not in {"JPEG", "PNG", "WEBP"}
                or max(picture.size) > 4096
                or picture.width * picture.height > 16000000
            ):
                raise ValueError
            picture.load()
            picture = ImageOps.exif_transpose(picture).convert("RGB")
            picture.thumbnail((256, 256) if kind == "avatar" else (2048, 2048))
            output = BytesIO()
            picture.save(output, "JPEG", quality=85)
    except (ValueError, OSError, UnidentifiedImageError, Image.DecompressionBombError):
        raise serializers.ValidationError(
            "Choose a valid JPG, PNG or WebP photo up to 4096 pixels per side."
        )
    photo = Photo.objects.create(
        owner=owner, kind=kind, data=output.getvalue(), content_type="image/jpeg"
    )
    return f"/media/photos/{photo.id}/"


@api_view(["POST"])
@parser_classes([MultiPartParser])
def upload_photo(request):
    upload = request.FILES.get("file")
    if not upload:
        return Response({"detail": "Choose a photo to upload."}, status=400)
    # Bound orphaned drafts as well as photos attached to recipes.
    if Photo.objects.filter(owner=request.user, kind="recipe").count() >= 4000:
        return Response(
            {"detail": "Your photo storage limit has been reached."}, status=400
        )
    if upload.size > 2 * 1024 * 1024:
        return Response({"detail": "Choose a photo under 2 MB."}, status=400)
    return Response({"url": store_photo(request.user, upload.read())}, status=201)


def references(recipe, url):
    return recipe.get("image") == url or url in recipe.get("photos", [])


def may_read_photo(photo, user):
    url = f"/media/photos/{photo.id}/"
    if user.is_authenticated and photo.owner_id == user.pk:
        return True
    if photo.kind == "avatar":
        return Profile.objects.filter(
            owner_id=photo.owner_id, avatar=url, is_public=True
        ).exists()
    if any(
        references(r, url)
        for r in SharedRecipe.objects.values_list("recipe", flat=True)
    ):
        return True
    return user.is_authenticated and any(
        references(r, url)
        for r in Recipe.objects.filter(owner=user).values("image", "photos")
    )


@api_view(["GET"])
@permission_classes([AllowAny])
def photo_file(request, photo_id):
    photo = get_object_or_404(Photo, pk=photo_id)
    if not may_read_photo(photo, request.user):
        raise Http404
    response = HttpResponse(bytes(photo.data), content_type=photo.content_type)
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


SAMPLES = {
    "pasta.jpg",
    "toast.jpg",
    "salad.jpg",
    "pancakes.jpg",
    "bowl.jpg",
    "soup.jpg",
    "no-photo.svg",
}


SAMPLES.update(
    f"{recipe['slug']}.jpg"
    for recipe in json.loads(
        (Path(__file__).with_name("seed_recipes.json")).read_text()
    )
)


def sample_file(request, name):
    if name not in SAMPLES:
        raise Http404
    asset = get_object_or_404(ImageAsset, key=f"sample:{name}")
    response = HttpResponse(bytes(asset.data), content_type=asset.content_type)
    response["X-Content-Type-Options"] = "nosniff"
    return response
