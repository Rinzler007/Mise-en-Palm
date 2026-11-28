import json
from django.contrib.auth import authenticate, login, logout, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.cache import cache
from django.db import transaction, connection, DatabaseError, IntegrityError
from django.db.models import F
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.http import require_GET, require_POST
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from .models import Recipe, Workspace, ResearchEvent, SharedRecipe, Follow
from .community import author_data
from .serializers import RecipeSerializer, WorkspaceSerializer

DEFAULT_SETTINGS = {
    "dwell": 900,
    "cooldown": 1200,
    "confidence": 0.75,
    "readSteps": False,
    "logging": True,
}


def shared_recipe_data(item, user):
    return {
        "id": str(item.pk),
        **author_data(item.owner),
        "likes": item.likes.count(),
        "liked": user.is_authenticated and item.likes.filter(owner=user).exists(),
        "commentCount": item.comments.count(),
        "isOwner": user.is_authenticated and item.owner_id == user.pk,
        "recipe": item.recipe,
    }


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
def shared_recipes_view(request):
    if request.method == "POST":
        if not request.user.is_authenticated:
            return Response({"detail": "Sign in to share a recipe."}, status=403)
        serializer = RecipeSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        source_id = data.pop("client_id")
        data["id"] = source_id
        if "photo_credits" in data:
            data["photoCredits"] = data.pop("photo_credits")
        # Personal favorites and private workspace state are never published.
        data["favorite"] = False
        item, created = SharedRecipe.objects.update_or_create(
            owner=request.user, source_id=source_id, defaults={"recipe": data}
        )
        return Response(
            shared_recipe_data(item, request.user), status=201 if created else 200
        )
    try:
        page = min(100000, max(1, int(request.query_params.get("page", "1"))))
    except ValueError:
        return Response({"detail": "Enter a valid page number."}, status=400)
    query = request.query_params.get("q", "")[:100]
    items = SharedRecipe.objects.select_related("owner")
    if query:
        items = items.filter(recipe__title__icontains=query)
    author = request.query_params.get("author")
    if author:
        try:
            items = items.filter(owner_id=int(author))
        except ValueError:
            return Response({"detail": "Choose a valid author."}, status=400)
    if request.query_params.get("following") == "1":
        if not request.user.is_authenticated:
            return Response({"detail": "Sign in to see followed authors."}, status=403)
        items = items.filter(
            owner_id__in=Follow.objects.filter(follower=request.user).values(
                "author_id"
            ),
            owner__profile__is_public=True,
        )
    total = items.count()
    return Response(
        {
            "recipes": [
                shared_recipe_data(item, request.user)
                for item in items[(page - 1) * 24 : page * 24]
            ],
            "page": page,
            "pages": max(1, (total + 23) // 24),
            "total": total,
        }
    )


@api_view(["GET", "DELETE"])
@permission_classes([AllowAny])
def shared_recipe_remove_view(request, recipe_id):
    if request.method == "GET":
        item = get_object_or_404(
            SharedRecipe.objects.select_related("owner"), pk=recipe_id
        )
        return Response(shared_recipe_data(item, request.user))
    if not request.user.is_authenticated:
        return Response({"detail": "Sign in to remove a publication."}, status=403)
    item = get_object_or_404(SharedRecipe, pk=recipe_id, owner=request.user)
    item.delete()
    return Response(status=204)


# Return the public account fields used by the browser. Password data stays in Django.
def user_data(user):
    return {"id": user.pk, "username": user.username}


# Read a JSON username/password pair. Invalid shapes return None to the caller.
# Passwords are neither logged nor included in the response.
def auth_data(request):
    try:
        data = json.loads(request.body)
        if not isinstance(data, dict):
            raise ValueError
        username, password = data.get("username", ""), data.get("password", "")
        if (
            not isinstance(username, str)
            or not isinstance(password, str)
            or len(username) > 150
            or len(password) > 256
        ):
            raise ValueError
        return username.strip(), password
    except (ValueError, TypeError):
        return None


# Count requests per address and action in a 60-second cache window.
# Ten attempts is an assigned limit. Separate processes need a shared cache.
def limited(request, action):
    # Development/single-process limiter. Use shared cache and an edge limiter in production.
    key = f'auth:{action}:{request.META.get("REMOTE_ADDR", "unknown")}'
    if cache.add(key, 1, timeout=60):
        return False
    try:
        count = cache.incr(key)
    except ValueError:
        return False
    return count > 10


@require_GET
@ensure_csrf_cookie
def session_view(request):
    # Issue the browser token used to verify later writes came from this site.
    return JsonResponse(
        {
            "user": user_data(request.user) if request.user.is_authenticated else None,
            "csrfToken": get_token(request),
        }
    )


@require_POST
@csrf_protect
def register_view(request):
    # Validate identity fields and the password before creating either database row.
    if limited(request, "register"):
        return JsonResponse(
            {"detail": "Too many attempts. Try again in a minute."}, status=429
        )
    credentials = auth_data(request)
    if credentials is None:
        return JsonResponse({"detail": "Enter a username and password."}, status=400)
    username, password = credentials
    User = get_user_model()
    user = User(username=username)
    try:
        user.full_clean(exclude=["password", "last_login", "date_joined"])
        validate_password(password, user)
        with transaction.atomic():
            user.set_password(password)
            user.save()
            Workspace.objects.create(owner=user, settings=DEFAULT_SETTINGS)
    except ValidationError as error:
        return JsonResponse({"detail": " ".join(error.messages)}, status=400)
    except IntegrityError:
        return JsonResponse({"detail": "This username is unavailable."}, status=400)
    login(request, user)
    return JsonResponse(
        {"user": user_data(user), "csrfToken": get_token(request)}, status=201
    )


@require_POST
@csrf_protect
def login_view(request):
    # Django checks the stored password hash and rotates the session on success.
    if limited(request, "login"):
        return JsonResponse(
            {"detail": "Too many attempts. Try again in a minute."}, status=429
        )
    credentials = auth_data(request)
    user = (
        authenticate(request, username=credentials[0], password=credentials[1])
        if credentials
        else None
    )
    if user is None:
        return JsonResponse(
            {"detail": "The username or password is incorrect."}, status=400
        )
    login(request, user)
    return JsonResponse({"user": user_data(user), "csrfToken": get_token(request)})


@require_POST
@csrf_protect
def logout_view(request):
    # End the current session and return a fresh token for the next sign-in.
    logout(request)
    return JsonResponse({"detail": "Signed out.", "csrfToken": get_token(request)})


def workspace_data(workspace):
    # Turn this owner's database rows into the JSON shape consumed by React.
    # Event timestamps are UTC-aware; optional fields remain inside event.data.
    events = []
    for event in ResearchEvent.objects.filter(owner=workspace.owner)[:10000]:
        events.append(
            {
                "id": event.client_id,
                "time": event.time.isoformat(),
                "session": event.session,
                "type": event.type,
                **event.data,
            }
        )
    return {
        "revision": workspace.revision,
        "initialized": workspace.initialized,
        "recipes": RecipeSerializer(
            Recipe.objects.filter(owner=workspace.owner), many=True
        ).data,
        "settings": {**DEFAULT_SETTINGS, **workspace.settings},
        "plan": workspace.plan,
        "shoppingChecked": workspace.shopping_checked,
        "events": events,
    }


@api_view(["GET", "PUT"])
def workspace_view(request):
    # GET returns account data. PUT validates the complete proposed state first.
    # The transaction below commits all records together or rolls everything back.
    workspace, _ = Workspace.objects.get_or_create(
        owner=request.user, defaults={"settings": DEFAULT_SETTINGS}
    )
    if request.method == "GET":
        with transaction.atomic():
            workspace = Workspace.objects.select_for_update().get(pk=workspace.pk)
            return Response(workspace_data(workspace))
    serializer = WorkspaceSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    with transaction.atomic():
        # Conditional update protects against concurrent tabs on SQLite and PostgreSQL.
        updated = Workspace.objects.filter(
            pk=workspace.pk, revision=data["revision"]
        ).update(
            revision=F("revision") + 1,
            initialized=True,
            settings=data["settings"],
            plan=data["plan"],
            shopping_checked=data["shoppingChecked"],
        )
        if not updated:
            return Response(
                {
                    "detail": "Your account changed in another window. Export unsaved changes, then reload."
                },
                status=409,
            )
        ids = []
        for position, recipe in enumerate(data["recipes"]):
            recipe = dict(recipe)
            client_id = recipe.pop("client_id")
            ids.append(client_id)
            Recipe.objects.update_or_create(
                owner=request.user,
                client_id=client_id,
                defaults={**recipe, "position": position},
            )
        Recipe.objects.filter(owner=request.user).exclude(client_id__in=ids).delete()
        event_ids = [event["id"] for event in data["events"]]
        existing_ids = set(
            ResearchEvent.objects.filter(
                owner=request.user, client_id__in=event_ids
            ).values_list("client_id", flat=True)
        )
        new_events = []
        for event in data["events"]:
            if event["id"] in existing_ids:
                continue
            event = dict(event)
            client_id = event.pop("id")
            fields = {key: event.pop(key) for key in ["time", "session", "type"]}
            new_events.append(
                ResearchEvent(
                    owner=request.user, client_id=client_id, **fields, data=event
                )
            )
        ResearchEvent.objects.bulk_create(new_events, batch_size=100)
        ResearchEvent.objects.filter(owner=request.user).exclude(
            client_id__in=event_ids
        ).delete()
        return Response(
            {"revision": data["revision"] + 1, "settings": data["settings"]}
        )


class RecipeViewSet(viewsets.ModelViewSet):
    serializer_class = RecipeSerializer
    lookup_field = "client_id"

    # Scope every list/detail/update/delete lookup to the authenticated account.
    def get_queryset(self):
        return Recipe.objects.filter(owner=self.request.user)

    def perform_create(self, serializer):
        # The server assigns ownership. A recipe change also advances the workspace
        # revision so an older browser snapshot cannot silently replace it.
        with transaction.atomic():
            workspace, _ = Workspace.objects.get_or_create(
                owner=self.request.user, defaults={"settings": DEFAULT_SETTINGS}
            )
            Workspace.objects.filter(pk=workspace.pk).update(
                revision=F("revision") + 1, initialized=True
            )
            client_id = serializer.validated_data["client_id"]
            if Recipe.objects.filter(
                owner=self.request.user, client_id=client_id
            ).exists():
                from rest_framework.exceptions import ValidationError

                raise ValidationError({"id": "This recipe ID already exists."})
            serializer.save(owner=self.request.user)

    def perform_update(self, serializer):
        # Keep recipe identity stable because meal plans refer to this identifier.
        from rest_framework.exceptions import ValidationError

        if (
            serializer.validated_data.get("client_id", serializer.instance.client_id)
            != serializer.instance.client_id
        ):
            raise ValidationError({"id": "A recipe ID cannot be changed."})
        with transaction.atomic():
            Workspace.objects.filter(owner=self.request.user).update(
                revision=F("revision") + 1
            )
            serializer.save()

    def perform_destroy(self, instance):
        # Remove planned references with the recipe in the same database transaction.
        with transaction.atomic():
            workspace = Workspace.objects.select_for_update().get(
                owner=self.request.user
            )
            workspace.plan = {
                d: remaining
                for d, r in workspace.plan.items()
                if (
                    remaining := (
                        [meal for meal in r if meal != instance.client_id]
                        if isinstance(r, list)
                        else (r if r != instance.client_id else None)
                    )
                )
            }
            workspace.revision += 1
            workspace.save()
            instance.delete()


@api_view(["GET"])
def my_publication(request):
    source = request.query_params.get("source", "")[:100]
    item = SharedRecipe.objects.filter(owner=request.user, source_id=source).first()
    return Response(
        {"publication": shared_recipe_data(item, request.user) if item else None}
    )


@require_GET
def health_view(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        return JsonResponse({"status": "unavailable"}, status=503)
    return JsonResponse({"status": "ok"})
