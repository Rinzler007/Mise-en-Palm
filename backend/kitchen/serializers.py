import math
from datetime import date
from rest_framework import serializers
from .models import Recipe


# Validate incoming quantities before recipes can reach the database.
# Units are recipe text such as g or tbsp. The server does not convert units.
class IngredientSerializer(serializers.Serializer):
    quantityText = serializers.CharField(
        max_length=100, allow_blank=True, required=False
    )
    amount = serializers.FloatField(min_value=0, max_value=1000000)
    unit = serializers.CharField(max_length=100, allow_blank=True)
    name = serializers.CharField(max_length=500)

    def validate_amount(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Enter a finite quantity.")
        return value


# A step may carry an optional duration in minutes. Cooking converts it to seconds.
class StepSerializer(serializers.Serializer):
    section = serializers.CharField(max_length=100, required=False, allow_blank=True)
    text = serializers.CharField(max_length=10000)
    minutes = serializers.FloatField(min_value=0.01, max_value=1440, required=False)

    def validate_minutes(self, value):
        if not math.isfinite(value):
            raise serializers.ValidationError("Enter a finite duration.")
        return value


# Translate the browser's id field to the owner-scoped client_id database column.
class PhotoCreditSerializer(serializers.Serializer):
    author = serializers.CharField(max_length=500)
    source = serializers.URLField(max_length=1000)
    license = serializers.CharField(max_length=100)
    licenseUrl = serializers.URLField(max_length=1000)

    def validate(self, value):
        if not value["source"].startswith("https://") or not value[
            "licenseUrl"
        ].startswith("https://"):
            raise serializers.ValidationError("Photo credits need HTTPS links.")
        return value


class RecipeSerializer(serializers.ModelSerializer):
    photoCredits = PhotoCreditSerializer(
        source="photo_credits", many=True, required=False, max_length=5
    )
    id = serializers.CharField(source="client_id", max_length=100)
    ingredients = IngredientSerializer(many=True, allow_empty=False)
    steps = StepSerializer(many=True, allow_empty=False)
    minutes = serializers.IntegerField(min_value=1, max_value=1440)
    servings = serializers.IntegerField(min_value=1, max_value=100)

    photos = serializers.ListField(
        child=serializers.CharField(max_length=1000), max_length=5, required=False
    )

    class Meta:
        model = Recipe
        fields = [
            "id",
            "title",
            "description",
            "category",
            "minutes",
            "servings",
            "image",
            "photos",
            "photoCredits",
            "color",
            "ingredients",
            "steps",
            "favorite",
        ]
        validators = []

    def validate_image(self, value):
        if value and not (
            value.startswith("/media/")
            or value.startswith("/assets/")
            or value.startswith("/Mise-en-Palm/assets/")
            or value.startswith("https://")
        ):
            raise serializers.ValidationError("Use a bundled image path or HTTPS URL.")
        request = self.context.get("request")
        if request and value.startswith("/media/photos/"):
            from .photos import may_read_photo
            from .models import Photo
            from uuid import UUID

            try:
                identifier = UUID(value.rstrip("/").split("/")[-1])
                photo = Photo.objects.get(pk=identifier, kind="recipe")
                if value != f"/media/photos/{photo.id}/" or not may_read_photo(
                    photo, request.user
                ):
                    raise ValueError
            except (ValueError, Photo.DoesNotExist):
                raise serializers.ValidationError(
                    "Choose a photo from your library or a shared recipe."
                )
        return value

    def validate_photos(self, value):
        for photo in value:
            self.validate_image(photo)
        return list(dict.fromkeys(value))

    def validate(self, value):
        if value.get("photos"):
            value["image"] = value["photos"][0]
        return value

    def validate_color(self, value):
        import re

        if not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            raise serializers.ValidationError("Use a six-digit hex color.")
        return value


# Hold and cooldown values are milliseconds. Confidence is a model score threshold.
# These ranges constrain input; they do not establish recognition accuracy.
class SettingsSerializer(serializers.Serializer):
    featuredRecipeId = serializers.CharField(
        max_length=100, required=False, allow_blank=True
    )
    dwell = serializers.IntegerField(min_value=400, max_value=2000)
    cooldown = serializers.IntegerField(min_value=500, max_value=3000)
    confidence = serializers.FloatField(min_value=0.5, max_value=0.95)
    readSteps = serializers.BooleanField()
    logging = serializers.BooleanField()


# Research records contain user observations and command metadata.
# Raw camera frames and audio are outside this schema.
class EventSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=100)
    time = serializers.DateTimeField()
    session = serializers.CharField(max_length=100)
    type = serializers.CharField(max_length=100)
    recipeId = serializers.CharField(max_length=100, required=False)
    step = serializers.IntegerField(min_value=0, required=False)
    source = serializers.ChoiceField(
        choices=["touch", "keyboard", "voice", "gesture"], required=False
    )
    details = serializers.JSONField(required=False)

    def validate_details(self, value):
        import json

        try:
            size = len(json.dumps(value, allow_nan=False))
        except (ValueError, TypeError):
            raise serializers.ValidationError("Details must contain valid JSON values.")
        if not isinstance(value, dict) or size > 20000:
            raise serializers.ValidationError("Details must be an object under 20 KB.")
        return value


# Check relationships within the submitted snapshot after checking each field.
# A meal plan must refer to a recipe present in that same proposed snapshot.
class WorkspaceSerializer(serializers.Serializer):
    revision = serializers.IntegerField(min_value=0)
    recipes = RecipeSerializer(many=True, allow_empty=True, max_length=500)
    settings = SettingsSerializer()
    events = EventSerializer(many=True, max_length=10000)
    plan = serializers.DictField(child=serializers.JSONField())
    shoppingChecked = serializers.ListField(
        child=serializers.CharField(max_length=600), max_length=10000
    )

    def validate(self, value):
        ids = [r["client_id"] for r in value["recipes"]]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Recipe IDs must be unique.")
        event_ids = [e["id"] for e in value["events"]]
        if len(event_ids) != len(set(event_ids)):
            raise serializers.ValidationError("Event IDs must be unique.")
        if len(value["plan"]) > 3660:
            raise serializers.ValidationError("Too many planned meals.")
        for key, recipe_id in value["plan"].items():
            try:
                date.fromisoformat(key)
            except ValueError:
                raise serializers.ValidationError("Meal plans need YYYY-MM-DD dates.")
            meals = [recipe_id] if isinstance(recipe_id, str) else recipe_id
            if not isinstance(meals, list) or not 1 <= len(meals) <= 50:
                raise serializers.ValidationError(
                    "Each day needs 1-50 planned recipes."
                )
            if any(not isinstance(meal, str) or meal not in ids for meal in meals):
                raise serializers.ValidationError("A planned recipe is missing.")
        return value
