from django.conf import settings
from django.db import models
import uuid


# One account owns one collection of preferences and dated meal-plan references.
# revision is a server-managed counter used to detect stale browser saves.
class Workspace(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="workspace"
    )
    settings = models.JSONField(default=dict)
    plan = models.JSONField(default=dict)
    shopping_checked = models.JSONField(default=list)
    revision = models.PositiveIntegerField(default=0)
    initialized = models.BooleanField(default=False)


# Store searchable recipe fields as columns and ordered ingredients/steps as JSON.
# The owner plus client_id pair is unique; different accounts can reuse an ID.
class Recipe(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="recipes"
    )
    client_id = models.CharField(max_length=100)
    title = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100)
    minutes = models.PositiveIntegerField()
    servings = models.PositiveIntegerField()
    image = models.CharField(max_length=1000, blank=True)
    photos = models.JSONField(default=list, blank=True)
    photo_credits = models.JSONField(default=list, blank=True)
    color = models.CharField(max_length=40, default="#e2d8c9")
    ingredients = models.JSONField(default=list)
    steps = models.JSONField(default=list)
    favorite = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["position", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "client_id"], name="owner_recipe_id"
            )
        ]


# Retain a timestamped observation for one account. Optional research fields live
# in data because command records and manual trial records contain different fields.
class ResearchEvent(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="research_events",
    )
    client_id = models.CharField(max_length=100)
    time = models.DateTimeField()
    session = models.CharField(max_length=100)
    type = models.CharField(max_length=100)
    data = models.JSONField(default=dict)

    class Meta:
        ordering = ["-time", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "client_id"], name="owner_event_id"
            )
        ]


class SharedRecipe(models.Model):
    """A deliberately published snapshot, separate from private account data."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    source_id = models.CharField(max_length=100)
    recipe = models.JSONField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "source_id"], name="owner_shared_recipe"
            )
        ]


class Profile(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile"
    )
    display_name = models.CharField(max_length=80, blank=True)
    bio = models.CharField(max_length=500, blank=True)
    avatar = models.TextField(blank=True)
    instagram = models.URLField(max_length=300, blank=True)
    website = models.URLField(max_length=300, blank=True)
    is_public = models.BooleanField(default=False)


class Follow(models.Model):
    follower = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="following_relationships",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="follower_relationships",
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["follower", "author"], name="unique_follow"
            ),
            models.CheckConstraint(
                condition=~models.Q(follower=models.F("author")), name="no_self_follow"
            ),
        ]


class RecipeLike(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    recipe = models.ForeignKey(
        SharedRecipe, on_delete=models.CASCADE, related_name="likes"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["owner", "recipe"], name="one_like_per_recipe"
            )
        ]


class RecipeComment(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    recipe = models.ForeignKey(
        SharedRecipe, on_delete=models.CASCADE, related_name="comments"
    )
    text = models.CharField(max_length=1500)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class Photo(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(
        max_length=10, choices=[("recipe", "Recipe"), ("avatar", "Avatar")]
    )
    data = models.BinaryField()
    content_type = models.CharField(max_length=100, default="image/jpeg")
    legacy_path = models.CharField(max_length=1000, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)


class ImageAsset(models.Model):
    key = models.CharField(max_length=1000, unique=True)
    data = models.BinaryField()
    content_type = models.CharField(max_length=100)
