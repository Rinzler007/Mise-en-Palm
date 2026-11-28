"""Add Harsh's supplied recipes without replacing existing account data."""

import json
import os
import secrets
from pathlib import Path
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import F
from kitchen.models import Workspace, Profile, Recipe, SharedRecipe
from kitchen.serializers import RecipeSerializer
from kitchen.views import DEFAULT_SETTINGS

DEMO = {
    "home": ("monika_das", "Monika Das"),
    "breakfast": ("sunil_das", "Sunil Das"),
    "weekend": ("shubhankar_das", "Shubhankar Das"),
}


class Command(BaseCommand):
    help = "Seed three clearly labelled demo accounts and sixteen supplied recipes. Existing data is retained."

    def add_arguments(self, parser):
        parser.add_argument("--owner", required=True)
        parser.add_argument("--credentials", required=True)

    def handle(self, *args, **options):
        User = get_user_model()
        try:
            owner = User.objects.get(username=options["owner"])
        except User.DoesNotExist:
            raise CommandError("The owner account does not exist.")
        raw = json.loads(
            (Path(__file__).resolve().parents[2] / "seed_recipes.json").read_text()
        )
        validated = []
        for recipe in raw:
            serializer = RecipeSerializer(data=recipe)
            serializer.is_valid(raise_exception=True)
            validated.append((recipe, dict(serializer.validated_data)))
        credentials = []
        created_recipes = 0
        created_shared = 0
        with transaction.atomic():
            accounts = {"harsh": owner}
            for key, (username, display_name) in DEMO.items():
                user, created = User.objects.get_or_create(username=username)
                if created:
                    password = secrets.token_urlsafe(18)
                    user.set_password(password)
                    user.save(update_fields=["password"])
                    credentials.append((username, password))
                    Profile.objects.create(
                        owner=user,
                        display_name=display_name,
                        bio="Demo account for testing Mise en Palm. These recipes were supplied by Harsh.",
                        is_public=True,
                    )
                elif not Profile.objects.filter(
                    owner=user, bio__startswith="Demo account for testing Mise en Palm."
                ).exists():
                    raise CommandError(
                        "A requested demo username belongs to an existing non-demo account."
                    )
                accounts[key] = user
            counters = {}
            for original, data in validated:
                data = dict(data)
                user = accounts[original["demoOwner"]]
                client_id = data.pop("client_id")
                workspace, _ = Workspace.objects.get_or_create(
                    owner=user,
                    defaults={"settings": dict(DEFAULT_SETTINGS), "initialized": True},
                )
                position = Recipe.objects.filter(owner=user).count()
                saved, created = Recipe.objects.get_or_create(
                    owner=user,
                    client_id=client_id,
                    defaults={**data, "position": position},
                )
                if created:
                    Workspace.objects.filter(pk=workspace.pk).update(
                        revision=F("revision") + 1, initialized=True
                    )
                    created_recipes += 1
                counters[user.pk] = counters.get(user.pk, 0) + 1
                # Two examples per account are explicitly published for the local demo.
                if counters[user.pk] <= 2:
                    snapshot = dict(RecipeSerializer(saved).data)
                    snapshot["favorite"] = False
                    _, made = SharedRecipe.objects.get_or_create(
                        owner=user, source_id=client_id, defaults={"recipe": snapshot}
                    )
                    created_shared += int(made)
            if credentials:
                target = Path(options["credentials"]).expanduser()
                target.parent.mkdir(parents=True, exist_ok=True)
                # Exclusive create prevents replacing a previous credential handoff.
                fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                with os.fdopen(fd, "w") as output:
                    output.write(
                        "Mise en Palm local demo accounts\n\nThese are clearly labelled demonstration accounts. Your own password was not changed.\n\n"
                    )
                    for username, password in credentials:
                        output.write(f"Username: {username}\nPassword: {password}\n\n")
        self.stdout.write(
            self.style.SUCCESS(
                f"Added {created_recipes} recipes and {created_shared} public demo publications. Existing recipes and passwords were retained."
            )
        )
