from copy import deepcopy
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, SimpleTestCase, Client, override_settings
from tempfile import TemporaryDirectory
from rest_framework.test import APIClient
from .models import Workspace, Recipe, ResearchEvent
from .views import DEFAULT_SETTINGS

RECIPE = {
    "id": "test-pasta",
    "title": "Pasta",
    "description": "Dinner",
    "category": "Weeknight favorites",
    "minutes": 15,
    "servings": 2,
    "image": "/assets/pasta.jpg",
    "color": "#e2d8c9",
    "favorite": False,
    "ingredients": [{"amount": 200, "unit": "g", "name": "Pasta"}],
    "steps": [{"text": "Boil the pasta.", "minutes": 10}],
}


def payload(revision=0):
    return {
        "revision": revision,
        "recipes": [deepcopy(RECIPE)],
        "settings": dict(DEFAULT_SETTINGS),
        "events": [],
        "plan": {},
        "shoppingChecked": [],
    }


class AuthorizationTests(TestCase):
    def setUp(self):
        cache.clear()
        User = get_user_model()
        self.alice = User.objects.create_user("alice", password="Recipe-test-only-953!")
        self.bob = User.objects.create_user("bob", password="Recipe-test-only-954!")
        Workspace.objects.create(owner=self.alice, settings=DEFAULT_SETTINGS)
        Workspace.objects.create(owner=self.bob, settings=DEFAULT_SETTINGS)
        self.client = APIClient()

    def test_anonymous_cannot_access_data(self):
        self.assertEqual(self.client.get("/api/workspace/").status_code, 403)
        self.assertEqual(self.client.get("/api/recipes/").status_code, 403)
        self.assertEqual(
            self.client.post("/api/recipes/", RECIPE, format="json").status_code, 403
        )

    def test_workspace_persists_recipes_plan_events_settings(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        data["plan"] = {"2026-11-09": "test-pasta"}
        data["events"] = [
            {
                "id": "event-1",
                "time": "2026-11-09T12:00:00Z",
                "session": "session-1",
                "type": "command",
                "source": "gesture",
                "step": 0,
                "recipeId": "test-pasta",
                "details": {"latencyMs": 900},
            }
        ]
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        self.assertEqual(Recipe.objects.get(owner=self.alice).title, "Pasta")
        self.assertEqual(
            ResearchEvent.objects.get(owner=self.alice).data["details"]["latencyMs"],
            900,
        )
        result = self.client.get("/api/workspace/").json()
        self.assertEqual(result["plan"], data["plan"])
        self.assertEqual(result["revision"], 1)
        self.assertEqual(result["events"][0]["id"], "event-1")

    def test_multiple_meals_persist_and_recipe_deletion_keeps_other_meals(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        second = deepcopy(RECIPE)
        second["id"] = "second-meal"
        data["recipes"].append(second)
        data["plan"] = {"2026-11-27": ["test-pasta", "second-meal", "test-pasta"]}
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        self.assertEqual(
            self.client.get("/api/workspace/").json()["plan"], data["plan"]
        )
        self.assertEqual(
            self.client.delete("/api/recipes/test-pasta/").status_code, 204
        )
        self.assertEqual(
            self.client.get("/api/workspace/").json()["plan"],
            {"2026-11-27": ["second-meal"]},
        )

    def test_meal_lists_reject_missing_recipes_and_invalid_values(self):
        self.client.force_authenticate(self.alice)
        for meals in (["missing"], [None], [], 123, ["test-pasta"] * 51):
            data = payload()
            data["plan"] = {"2026-11-27": meals}
            self.assertEqual(
                self.client.put("/api/workspace/", data, format="json").status_code, 400
            )

    def test_featured_recipe_choice_is_optional_persistent_and_account_scoped(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        data["settings"]["featuredRecipeId"] = "test-pasta"
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        saved = self.client.get("/api/workspace/").json()
        self.assertEqual(saved["settings"]["featuredRecipeId"], "test-pasta")
        self.client.force_authenticate(self.bob)
        self.assertNotIn(
            "featuredRecipeId", self.client.get("/api/workspace/").json()["settings"]
        )
        self.client.force_authenticate(self.alice)
        data["revision"] = saved["revision"]
        data["settings"]["featuredRecipeId"] = ""
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        self.assertEqual(
            self.client.get("/api/workspace/").json()["settings"]["featuredRecipeId"],
            "",
        )

    def test_account_isolation_and_identifier_collision(self):
        self.client.force_authenticate(self.alice)
        self.client.put("/api/workspace/", payload(), format="json")
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get("/api/recipes/test-pasta/").status_code, 404)
        self.assertEqual(
            self.client.patch(
                "/api/recipes/test-pasta/", {"title": "Stolen"}, format="json"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete("/api/recipes/test-pasta/").status_code, 404
        )
        self.assertEqual(self.client.get("/api/workspace/").json()["recipes"], [])
        own = payload()
        own["recipes"][0]["title"] = "Bob pasta"
        self.assertEqual(
            self.client.put("/api/workspace/", own, format="json").status_code, 200
        )
        self.assertEqual(Recipe.objects.get(owner=self.alice).title, "Pasta")
        self.assertEqual(Recipe.objects.get(owner=self.bob).title, "Bob pasta")

    def test_stale_revision_cannot_overwrite(self):
        self.client.force_authenticate(self.alice)
        self.client.put("/api/workspace/", payload(), format="json")
        stale = payload()
        stale["recipes"][0]["title"] = "Stale"
        self.assertEqual(
            self.client.put("/api/workspace/", stale, format="json").status_code, 409
        )
        self.assertEqual(Recipe.objects.get(owner=self.alice).title, "Pasta")

    def test_invalid_payload_is_atomic(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        data["recipes"][0]["servings"] = 0
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 400
        )
        self.assertFalse(Recipe.objects.exists())
        self.assertEqual(Workspace.objects.get(owner=self.alice).revision, 0)

    def test_plan_cannot_reference_another_accounts_recipe(self):
        self.client.force_authenticate(self.bob)
        data = payload()
        data["plan"] = {"2026-11-09": "private-recipe"}
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 400
        )

    def test_duplicate_ids_and_unsafe_images_rejected(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        data["recipes"].append(deepcopy(RECIPE))
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 400
        )
        data = payload()
        data["recipes"][0]["image"] = "javascript:alert(1)"
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 400
        )

    def test_recipe_crud_uses_request_owner_and_updates_revision(self):
        self.client.force_authenticate(self.alice)
        data = {**RECIPE, "owner": self.bob.pk}
        self.assertEqual(
            self.client.post("/api/recipes/", data, format="json").status_code, 201
        )
        self.assertEqual(Recipe.objects.get().owner, self.alice)
        self.assertEqual(
            self.client.patch(
                "/api/recipes/test-pasta/", {"title": "Updated"}, format="json"
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.delete("/api/recipes/test-pasta/").status_code, 204
        )
        self.assertEqual(Workspace.objects.get(owner=self.alice).revision, 3)

    def test_event_snapshot_round_trip(self):
        self.client.force_authenticate(self.alice)
        data = payload()
        data["events"] = [
            {
                "id": "e1",
                "time": "2026-11-09T12:00:00Z",
                "session": "s1",
                "type": "trial",
                "details": {"outcome": "correct"},
            }
        ]
        self.client.put("/api/workspace/", data, format="json")
        data["revision"] = 1
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        self.assertEqual(ResearchEvent.objects.count(), 1)


class SessionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True)

    def token(self):
        return self.client.get("/api/auth/session/").json()["csrfToken"]

    def post(self, path, data, token):
        return self.client.post(
            path, data, content_type="application/json", HTTP_X_CSRFTOKEN=token
        )

    def test_login_and_registration_require_csrf(self):
        for path in ["register", "login", "logout"]:
            self.assertEqual(
                self.client.post(
                    f"/api/auth/{path}/", {}, content_type="application/json"
                ).status_code,
                403,
            )

    def test_registration_password_hash_and_session_logout(self):
        token = self.token()
        credentials = {"username": "newcook", "password": "Kitchen-test-only-853!"}
        response = self.post("/api/auth/register/", credentials, token)
        self.assertEqual(response.status_code, 201, response.content)
        user = get_user_model().objects.get(username="newcook")
        self.assertNotEqual(user.password, credentials["password"])
        self.assertTrue(user.check_password(credentials["password"]))
        self.assertTrue(self.client.cookies["sessionid"]["httponly"])
        token = response.json()["csrfToken"]
        self.assertEqual(self.client.get("/api/workspace/").status_code, 200)
        self.assertEqual(self.post("/api/auth/logout/", {}, token).status_code, 200)
        self.assertEqual(self.client.get("/api/workspace/").status_code, 403)
        response = self.post("/api/auth/login/", credentials, self.token())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            self.client.get("/api/auth/session/").json()["user"]["username"], "newcook"
        )

    def test_weak_password_and_wrong_credentials_rejected(self):
        token = self.token()
        self.assertEqual(
            self.post(
                "/api/auth/register/",
                {"username": "cook", "password": "password"},
                token,
            ).status_code,
            400,
        )
        self.assertFalse(get_user_model().objects.exists())
        self.assertEqual(
            self.post(
                "/api/auth/login/", {"username": "missing", "password": "bad"}, token
            ).status_code,
            400,
        )

    def test_authenticated_write_requires_csrf(self):
        user = get_user_model().objects.create_user(
            "cook", password="Kitchen-test-only-853!"
        )
        self.client.force_login(user)
        self.assertEqual(
            self.client.put(
                "/api/workspace/", payload(), content_type="application/json"
            ).status_code,
            403,
        )

    def test_login_attempts_are_limited(self):
        token = self.token()
        for _ in range(10):
            self.post("/api/auth/login/", {}, token)
        self.assertEqual(self.post("/api/auth/login/", {}, token).status_code, 429)


class SharedRecipeTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.alice = User.objects.create_user("sharing-alice")
        self.bob = User.objects.create_user("sharing-bob")
        self.client = APIClient()

    def publish(self):
        self.client.force_authenticate(self.alice)
        response = self.client.post("/api/shared-recipes/", RECIPE, format="json")
        self.assertEqual(response.status_code, 201)
        return response.data["id"]

    def test_private_recipes_are_not_automatically_published(self):
        self.client.force_authenticate(self.alice)
        self.client.put("/api/workspace/", payload(), format="json")
        self.client.force_authenticate(None)
        result = self.client.get("/api/shared-recipes/")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data["total"], 0)

    def test_only_signed_in_users_can_publish(self):
        self.assertEqual(
            self.client.post("/api/shared-recipes/", RECIPE, format="json").status_code,
            403,
        )

    def test_public_snapshot_does_not_leak_private_fields(self):
        self.publish()
        self.client.force_authenticate(None)
        item = self.client.get("/api/shared-recipes/").data["recipes"][0]
        self.assertEqual(item["author"], "sharing-alice")
        self.assertFalse(item["isOwner"])
        self.assertEqual(
            set(item),
            {
                "id",
                "author",
                "authorId",
                "likes",
                "liked",
                "commentCount",
                "isOwner",
                "recipe",
            },
        )
        self.assertEqual(set(item["recipe"]), set(RECIPE))
        self.assertFalse(item["recipe"]["favorite"])

    def test_other_user_cannot_remove_publication(self):
        recipe_id = self.publish()
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.delete(f"/api/shared-recipes/{recipe_id}/").status_code, 404
        )
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.delete(f"/api/shared-recipes/{recipe_id}/").status_code, 204
        )
        self.assertEqual(self.client.get("/api/shared-recipes/").data["total"], 0)

    def test_resharing_updates_one_snapshot_and_validates_recipe(self):
        self.publish()
        changed = deepcopy(RECIPE)
        changed["title"] = "Updated pasta"
        self.assertEqual(
            self.client.post(
                "/api/shared-recipes/", changed, format="json"
            ).status_code,
            200,
        )
        data = self.client.get("/api/shared-recipes/?q=Updated").data
        self.assertEqual(data["total"], 1)
        self.assertEqual(data["recipes"][0]["recipe"]["title"], "Updated pasta")
        changed["steps"] = []
        self.assertEqual(
            self.client.post(
                "/api/shared-recipes/", changed, format="json"
            ).status_code,
            400,
        )

    def test_published_recipe_can_be_copied_into_another_private_workspace(self):
        self.publish()
        shared = self.client.get("/api/shared-recipes/").data["recipes"][0]["recipe"]
        self.client.force_authenticate(self.bob)
        data = payload()
        copied = deepcopy(shared)
        copied["id"] = "independent-copy"
        data["recipes"] = [copied]
        self.assertEqual(
            self.client.put("/api/workspace/", data, format="json").status_code, 200
        )
        self.assertTrue(
            Recipe.objects.filter(owner=self.bob, client_id="independent-copy").exists()
        )
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.get("/api/recipes/independent-copy/").status_code, 404
        )


class CommunityTests(TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        override = override_settings(MEDIA_ROOT=folder.name)
        override.enable()
        self.addCleanup(override.disable)
        from .models import Profile, SharedRecipe

        User = get_user_model()
        self.alice = User.objects.create_user("author", email="private@example.com")
        self.bob = User.objects.create_user("reader")
        self.other = User.objects.create_user("other-reader")
        self.profile = Profile.objects.create(
            owner=self.alice,
            display_name="Alice cooks",
            bio="Private bio",
            is_public=False,
        )
        self.shared = SharedRecipe.objects.create(
            owner=self.alice, source_id="pasta", recipe=deepcopy(RECIPE)
        )
        self.client = APIClient()

    def test_user_search_matches_public_names_and_hides_private_accounts(self):
        from .models import Profile

        self.profile.is_public = True
        self.profile.save()
        Profile.objects.create(
            owner=self.bob, display_name="Hidden reader", is_public=False
        )
        result = self.client.get("/api/profiles/?q=ALICE").json()
        self.assertEqual(
            [person["id"] for person in result["profiles"]], [self.alice.pk]
        )
        self.assertNotIn("email", result["profiles"][0])
        self.assertNotIn("bio", result["profiles"][0])
        self.assertEqual(self.client.get("/api/profiles/?q=author").json()["total"], 1)
        self.assertEqual(self.client.get("/api/profiles/?q=reader").json()["total"], 0)
        self.assertEqual(self.client.get("/api/profiles/?q=absent").json()["total"], 0)
        self.assertEqual(self.client.get("/api/profiles/").json()["total"], 0)
        self.alice.is_active = False
        self.alice.save()
        self.assertEqual(self.client.get("/api/profiles/?q=author").json()["total"], 0)

    def test_user_search_is_paginated(self):
        from .models import Profile

        User = get_user_model()
        for index in range(25):
            user = User.objects.create_user(f"searchcook{index:02d}")
            Profile.objects.create(owner=user, is_public=True)
        first = self.client.get("/api/profiles/?q=searchcook").json()
        second = self.client.get("/api/profiles/?q=searchcook&page=2").json()
        self.assertEqual(first["total"], 25)
        self.assertEqual(first["pages"], 2)
        self.assertEqual(len(first["profiles"]), 24)
        self.assertEqual(len(second["profiles"]), 1)
        self.assertNotIn(
            second["profiles"][0]["id"], [person["id"] for person in first["profiles"]]
        )
        self.assertEqual(
            self.client.get("/api/profiles/?page=invalid").status_code, 400
        )

    def test_public_kitchen_only_features_explicitly_shared_recipe(self):
        self.profile.is_public = True
        self.profile.save()
        Workspace.objects.create(
            owner=self.alice, settings={**DEFAULT_SETTINGS, "featuredRecipeId": "pasta"}
        )
        data = self.client.get(f"/api/profiles/{self.alice.pk}/").json()
        self.assertEqual(data["featuredPublicationId"], str(self.shared.pk))
        workspace = Workspace.objects.get(owner=self.alice)
        workspace.settings["featuredRecipeId"] = "private-recipe"
        workspace.save()
        data = self.client.get(f"/api/profiles/{self.alice.pk}/").json()
        self.assertIsNone(data["featuredPublicationId"])
        self.profile.is_public = False
        self.profile.save()
        self.assertNotIn(
            "featuredPublicationId",
            self.client.get(f"/api/profiles/{self.alice.pk}/").json(),
        )

    def test_following_kitchens_omit_private_profiles(self):
        from .models import Follow, Profile

        self.profile.is_public = True
        self.profile.save()
        Profile.objects.create(owner=self.bob, is_public=True, display_name="Bob cooks")
        Profile.objects.create(owner=self.other, is_public=False)
        Follow.objects.create(follower=self.alice, author=self.bob)
        Follow.objects.create(follower=self.alice, author=self.other)
        data = self.client.get(f"/api/profiles/{self.alice.pk}/").json()
        self.assertEqual([cook["id"] for cook in data["followingCooks"]], [self.bob.pk])
        self.assertEqual(data["following"], 1)
        self.bob.is_active = False
        self.bob.save()
        unavailable = self.client.get(f"/api/profiles/{self.alice.pk}/").json()
        self.assertEqual(unavailable["following"], 0)
        self.assertEqual(unavailable["followingCooks"], [])
        self.profile.is_public = False
        self.profile.save()
        self.assertNotIn(
            "followingCooks", self.client.get(f"/api/profiles/{self.alice.pk}/").json()
        )

    def test_private_profile_fields_are_not_exposed(self):
        result = self.client.get(f"/api/profiles/{self.alice.pk}/")
        self.assertEqual(set(result.data), {"id", "username", "isOwner", "is_public"})
        self.client.force_authenticate(self.alice)
        own = self.client.get("/api/profile/")
        self.assertEqual(own.data["bio"], "Private bio")
        self.assertNotIn("email", own.data)

    def test_profile_write_ownership_and_safe_links(self):
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.put(
                f"/api/profiles/{self.alice.pk}/", {}, format="json"
            ).status_code,
            405,
        )
        self.assertEqual(
            self.client.put(
                "/api/profile/",
                {"instagram": "https://evil.example/", "is_public": True},
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.put(
                "/api/profile/", {"website": "javascript:alert(1)"}, format="json"
            ).status_code,
            400,
        )
        result = self.client.put(
            "/api/profile/",
            {
                "display_name": "Bob cooks",
                "bio": "Vegetables",
                "instagram": "https://www.instagram.com/bob/",
                "website": "https://example.com",
                "is_public": True,
            },
            format="json",
        )
        self.assertEqual(result.status_code, 200)
        self.client.force_authenticate(None)
        result = self.client.get(f"/api/profiles/{self.bob.pk}/")
        self.assertEqual(result.data["display_name"], "Bob cooks")
        self.assertNotIn("email", result.data)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.display_name, "Alice cooks")

    def test_profile_picture_is_validated_and_normalized(self):
        from PIL import Image
        from io import BytesIO
        import base64

        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.put(
                "/api/profile/",
                {"avatar": "data:image/svg+xml;base64,AAAA"},
                format="json",
            ).status_code,
            400,
        )
        output = BytesIO()
        Image.new("RGB", (500, 300)).save(output, format="PNG")
        data = "data:image/png;base64," + base64.b64encode(output.getvalue()).decode()
        result = self.client.put("/api/profile/", {"avatar": data}, format="json")
        self.assertEqual(result.status_code, 200)
        from .models import Photo

        photo = Photo.objects.get(owner=self.alice, kind="avatar")
        self.assertEqual(result.data["avatar"], f"/media/photos/{photo.id}/")
        picture = Image.open(BytesIO(bytes(photo.data)))
        self.assertEqual(picture.format, "JPEG")
        self.assertLessEqual(max(picture.size), 256)
        self.assertEqual(
            self.client.put("/api/profile/", {"avatar": ""}, format="json").status_code,
            200,
        )

    def test_follow_requires_public_profile_and_is_idempotent(self):
        from .models import Follow

        url = f"/api/profiles/{self.alice.pk}/follow/"
        self.assertEqual(
            self.client.put(url, {"following": True}, format="json").status_code, 403
        )
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.put(url, {"following": True}, format="json").status_code, 403
        )
        self.profile.is_public = True
        self.profile.save()
        for _ in range(2):
            self.assertEqual(
                self.client.put(url, {"following": True}, format="json").status_code,
                200,
            )
        self.assertEqual(Follow.objects.count(), 1)
        feed = self.client.get("/api/shared-recipes/?following=1")
        self.assertEqual(feed.data["total"], 1)
        self.profile.is_public = False
        self.profile.save()
        self.assertEqual(
            self.client.get("/api/shared-recipes/?following=1").data["total"], 0
        )
        self.assertEqual(
            self.client.put(url, {"following": False}, format="json").status_code, 200
        )
        self.assertEqual(Follow.objects.count(), 0)
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.put(url, {"following": True}, format="json").status_code, 400
        )

    def test_likes_require_signin_and_cannot_duplicate(self):
        from .models import RecipeLike

        url = f"/api/shared-recipes/{self.shared.pk}/like/"
        self.assertEqual(
            self.client.put(url, {"liked": True}, format="json").status_code, 403
        )
        self.client.force_authenticate(self.bob)
        for _ in range(2):
            result = self.client.put(url, {"liked": True}, format="json")
            self.assertEqual(result.data["likes"], 1)
        self.assertEqual(RecipeLike.objects.count(), 1)
        self.assertEqual(
            self.client.put(url, {"liked": False}, format="json").data["likes"], 0
        )

    def test_comment_validation_and_delete_permissions(self):
        url = f"/api/shared-recipes/{self.shared.pk}/comments/"
        self.assertEqual(
            self.client.post(url, {"text": "Nice"}, format="json").status_code, 403
        )
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.post(url, {"text": " "}, format="json").status_code, 400
        )
        self.assertEqual(
            self.client.post(url, {"text": "x" * 1501}, format="json").status_code, 400
        )
        result = self.client.post(
            url, {"text": "A little lemon works well."}, format="json"
        )
        self.assertEqual(result.status_code, 201)
        comment_id = result.data["id"]
        self.client.force_authenticate(self.other)
        self.assertFalse(self.client.get(url).data["comments"][0]["canDelete"])
        self.assertEqual(
            self.client.delete(f"/api/comments/{comment_id}/").status_code, 404
        )
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.delete(f"/api/comments/{comment_id}/").status_code, 204
        )
        self.client.force_authenticate(self.bob)
        own = self.client.post(url, {"text": "Second comment"}, format="json").data[
            "id"
        ]
        self.assertEqual(self.client.delete(f"/api/comments/{own}/").status_code, 204)

    def test_public_detail_and_comment_rate_limit(self):
        from .models import RecipeComment

        self.assertEqual(
            self.client.get(f"/api/shared-recipes/{self.shared.pk}/").status_code, 200
        )
        self.client.force_authenticate(self.bob)
        RecipeComment.objects.bulk_create(
            [
                RecipeComment(owner=self.bob, recipe=self.shared, text="test")
                for _ in range(20)
            ]
        )
        url = f"/api/shared-recipes/{self.shared.pk}/comments/"
        self.assertEqual(
            self.client.post(url, {"text": "one too many"}, format="json").status_code,
            429,
        )
        result = self.client.get(url)
        self.assertEqual(len(result.data["comments"]), 20)
        self.assertEqual(result.data["total"], 20)

    def test_session_writes_require_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.alice)
        self.assertEqual(
            client.put(
                "/api/profile/",
                data={"bio": "blocked"},
                content_type="application/json",
            ).status_code,
            403,
        )
        self.assertEqual(
            client.post(
                f"/api/shared-recipes/{self.shared.pk}/comments/",
                data={"text": "blocked"},
                content_type="application/json",
            ).status_code,
            403,
        )


class RecipeDocumentTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user("document-cook")
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def export(self, recipes=None, format="docx"):
        return self.client.post(
            "/api/recipe-documents/export/",
            {"recipes": recipes or [RECIPE], "format": format},
            format="json",
        )

    def upload(self, raw):
        from django.core.files.uploadedfile import SimpleUploadedFile

        return self.client.post(
            "/api/recipe-documents/import/",
            {
                "file": SimpleUploadedFile(
                    "recipes.docx",
                    raw,
                    content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
            format="multipart",
        )

    def test_word_round_trip_preserves_fields_without_writing_database(self):
        result = self.export()
        self.assertEqual(result.status_code, 200)
        imported = self.upload(result.content)
        self.assertEqual(imported.status_code, 200, imported.data)
        recipe = imported.data["recipes"][0]
        for key in RECIPE:
            if key not in {"id", "favorite"}:
                self.assertEqual(recipe[key], RECIPE[key])
        self.assertNotEqual(recipe["id"], RECIPE["id"])
        self.assertEqual(Recipe.objects.count(), 0)

    def test_edited_word_and_multiple_recipes_can_be_reviewed(self):
        from docx import Document
        from io import BytesIO

        second = deepcopy(RECIPE)
        second["id"] = "another-recipe"
        second["title"] = "Mise en Palm recipe"
        second["description"] = ""
        result = self.export([RECIPE, second])
        doc = Document(BytesIO(result.content))
        doc.tables[1].rows[1].cells[0].text = "350"
        doc.tables[2].rows[1].cells[1].text = "Boil gently.\nDrain carefully."
        output = BytesIO()
        doc.save(output)
        imported = self.upload(output.getvalue())
        self.assertEqual(imported.status_code, 200, imported.data)
        recipes = imported.data["recipes"]
        self.assertEqual(len(recipes), 2)
        self.assertEqual(recipes[0]["ingredients"][0]["amount"], 350)
        self.assertEqual(
            recipes[0]["steps"][0]["text"], "Boil gently.\nDrain carefully."
        )
        self.assertEqual(recipes[1]["description"], "")

    def test_damaged_unrelated_and_invalid_documents_are_rejected(self):
        self.assertEqual(self.upload(b"not a word document").status_code, 400)
        from docx import Document
        from io import BytesIO

        doc = Document()
        doc.add_paragraph("Unrelated document")
        output = BytesIO()
        doc.save(output)
        self.assertEqual(self.upload(output.getvalue()).status_code, 400)
        doc = Document(BytesIO(self.export().content))
        doc.tables[1].rows[1].cells[0].text = "-5"
        output = BytesIO()
        doc.save(output)
        self.assertEqual(self.upload(output.getvalue()).status_code, 400)

    def test_pdf_output_is_a_real_document(self):
        result = self.export(format="pdf")
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result["Content-Type"], "application/pdf")
        self.assertTrue(result.content.startswith(b"%PDF-"))

    def test_document_endpoints_require_signin_and_csrf(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.export().status_code, 403)
        self.assertEqual(self.upload(b"anything").status_code, 403)
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(
            client.post(
                "/api/recipe-documents/export/",
                data={"recipes": [RECIPE], "format": "pdf"},
                content_type="application/json",
            ).status_code,
            403,
        )

    def test_corrupt_or_duplicate_zip_parts_are_rejected(self):
        from zipfile import ZipFile
        from io import BytesIO

        raw = self.export().content
        output = BytesIO()
        with ZipFile(BytesIO(raw)) as original, ZipFile(output, "w") as changed:
            for item in original.infolist():
                changed.writestr(item.filename, original.read(item.filename))
            changed.writestr("word/document.xml", b"duplicate")
        self.assertEqual(self.upload(output.getvalue()).status_code, 400)


class PhotoAccessTests(TestCase):
    def setUp(self):
        cache.clear()
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        setting = override_settings(MEDIA_ROOT=folder.name)
        setting.enable()
        self.addCleanup(setting.disable)
        self.alice = get_user_model().objects.create_user("photo-alice")
        self.bob = get_user_model().objects.create_user("photo-bob")
        self.client = APIClient()

    def upload(self, raw=None):
        from io import BytesIO
        from PIL import Image
        from django.core.files.uploadedfile import SimpleUploadedFile

        if raw is None:
            out = BytesIO()
            Image.new("RGB", (24, 16)).save(out, "PNG")
            raw = out.getvalue()
        return self.client.post(
            "/api/photos/",
            {"file": SimpleUploadedFile("photo.png", raw, content_type="image/png")},
            format="multipart",
        )

    def test_upload_bytes_are_in_database_without_creating_files(self):
        from pathlib import Path
        from django.conf import settings
        from .models import Photo

        self.client.force_authenticate(self.alice)
        uploaded = self.upload()
        self.assertEqual(uploaded.status_code, 201)
        photo = Photo.objects.get(owner=self.alice)
        self.assertTrue(bytes(photo.data).startswith(b"\xff\xd8"))
        self.assertEqual(list(Path(settings.MEDIA_ROOT).rglob("*")), [])
        response = self.client.get(uploaded.data["url"])
        self.assertEqual(response.content, bytes(photo.data))
        self.assertEqual(response["Content-Type"], "image/jpeg")

    def test_private_photos_are_owner_only_until_published(self):
        self.client.force_authenticate(self.alice)
        uploaded = self.upload()
        self.assertEqual(uploaded.status_code, 201)
        url = uploaded.data["url"]
        self.assertEqual(self.client.get(url).status_code, 200)
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(url).status_code, 404)
        stolen = {**deepcopy(RECIPE), "image": url, "photos": [url]}
        self.assertEqual(
            self.client.post("/api/shared-recipes/", stolen, format="json").status_code,
            400,
        )
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.alice)
        shared = self.client.post("/api/shared-recipes/", stolen, format="json")
        self.assertEqual(shared.status_code, 201, shared.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 200)
        self.client.force_authenticate(self.bob)
        self.assertEqual(
            self.client.post("/api/recipes/", stolen, format="json").status_code, 201
        )
        self.client.force_authenticate(self.alice)
        self.client.delete(f'/api/shared-recipes/{shared.data["id"]}/')
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_upload_validation_and_five_photo_limit(self):
        self.assertEqual(self.upload().status_code, 403)
        self.client.force_authenticate(self.alice)
        self.assertEqual(self.upload(b"<svg>not a photo</svg>").status_code, 400)
        self.assertEqual(self.upload(b"x" * (2 * 1024 * 1024 + 1)).status_code, 400)
        recipe = {
            **deepcopy(RECIPE),
            "photos": [f"https://example.com/{n}.jpg" for n in range(6)],
        }
        self.assertEqual(
            self.client.post("/api/recipes/", recipe, format="json").status_code, 400
        )
        recipe["photos"].pop()
        saved = self.client.post("/api/recipes/", recipe, format="json")
        self.assertEqual(saved.status_code, 201, saved.data)
        self.assertEqual(saved.data["image"], recipe["photos"][0])

    def test_profile_photo_visibility_and_foreign_photo_reuse(self):
        import base64
        from io import BytesIO
        from PIL import Image

        out = BytesIO()
        Image.new("RGB", (24, 16)).save(out, "PNG")
        self.client.force_authenticate(self.alice)
        data = "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()
        saved = self.client.put("/api/profile/", {"avatar": data}, format="json")
        self.assertEqual(saved.status_code, 200, saved.data)
        url = saved.data["avatar"]
        self.client.force_authenticate(self.bob)
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(
            self.client.put(
                "/api/profile/", {"avatar": url}, format="json"
            ).status_code,
            400,
        )
        self.client.force_authenticate(self.alice)
        self.assertEqual(
            self.client.put(
                "/api/profile/", {"avatar": url, "is_public": True}, format="json"
            ).status_code,
            200,
        )
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_guest_reads_shared_recipes_and_comments_but_cannot_interact(self):
        from .models import SharedRecipe

        shared = SharedRecipe.objects.create(
            owner=self.alice, source_id="pasta", recipe=deepcopy(RECIPE)
        )
        self.assertEqual(
            self.client.get(f"/api/shared-recipes/{shared.id}/").status_code, 200
        )
        self.assertEqual(
            self.client.get(f"/api/shared-recipes/{shared.id}/comments/").status_code,
            200,
        )
        self.assertEqual(
            self.client.put(
                f"/api/shared-recipes/{shared.id}/like/", {"liked": True}, format="json"
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/api/shared-recipes/{shared.id}/comments/",
                {"text": "Hello"},
                format="json",
            ).status_code,
            403,
        )

    def test_cleanup_verifies_entire_batch_before_removing_files(self):
        from django.core.management import call_command
        from django.core.management.base import CommandError
        from django.conf import settings
        from pathlib import Path
        from io import StringIO
        from .models import ImageAsset

        with TemporaryDirectory() as root, override_settings(BASE_DIR=Path(root)):
            media = Path(settings.MEDIA_ROOT)
            first = media / "first.jpg"
            second = media / "second.jpg"
            first.write_bytes(b"first-photo")
            second.write_bytes(b"second-photo")
            ImageAsset.objects.create(
                key="legacy:first.jpg", data=b"first-photo", content_type="image/jpeg"
            )
            ImageAsset.objects.create(
                key="legacy:second.jpg", data=b"wrong-bytes", content_type="image/jpeg"
            )
            with self.assertRaises(CommandError):
                call_command(
                    "remove_migrated_image_files",
                    remove_verified=True,
                    stdout=StringIO(),
                )
            self.assertTrue(first.exists())
            self.assertTrue(second.exists())
            ImageAsset.objects.filter(key="legacy:second.jpg").update(
                data=b"second-photo"
            )
            call_command("remove_migrated_image_files", stdout=StringIO())
            self.assertTrue(first.exists())
            call_command(
                "remove_migrated_image_files", remove_verified=True, stdout=StringIO()
            )
            self.assertFalse(first.exists())
            self.assertFalse(second.exists())
            self.assertEqual(
                bytes(ImageAsset.objects.get(key="legacy:first.jpg").data),
                b"first-photo",
            )

    def test_samples_and_old_paths_resolve_without_frontend_files(self):
        from .models import ImageAsset

        ImageAsset.objects.update_or_create(
            key="sample:pasta.jpg",
            defaults={"data": b"sample-test-bytes", "content_type": "image/jpeg"},
        )
        self.assertEqual(self.client.get("/media/samples/pasta.jpg").status_code, 200)
        self.assertEqual(self.client.get("/assets/pasta.jpg").status_code, 200)
        self.assertEqual(self.client.get("/media/samples/unknown.jpg").status_code, 404)


class DemoSeedTests(TestCase):
    def test_seeding_retains_existing_recipes_and_is_repeatable(self):
        from django.core.management import call_command
        from .models import Profile, SharedRecipe
        from io import StringIO
        from pathlib import Path
        import json

        owner = get_user_model().objects.create_user(
            "seed-owner", password="Existing-password-123!"
        )
        Recipe.objects.create(
            owner=owner,
            client_id="keep-existing",
            title="Keep me",
            category="Weeknight favorites",
            minutes=10,
            servings=2,
            ingredients=[],
            steps=[],
        )
        before = owner.password
        with TemporaryDirectory() as folder:
            credentials = str(Path(folder) / "accounts.txt")
            call_command(
                "seed_demo_kitchens",
                owner=owner.username,
                credentials=credentials,
                stdout=StringIO(),
            )
            self.assertEqual(get_user_model().objects.count(), 4)
            self.assertEqual(Recipe.objects.count(), 17)
            self.assertEqual(SharedRecipe.objects.count(), 8)
            self.assertEqual(Profile.objects.filter(is_public=True).count(), 3)
            self.assertEqual(Path(credentials).stat().st_mode & 0o777, 0o600)
            content = Path(credentials).read_text()
            self.assertEqual(content.count("Username:"), 3)
            owner.refresh_from_db()
            self.assertEqual(owner.password, before)
            call_command(
                "seed_demo_kitchens",
                owner=owner.username,
                credentials=credentials,
                stdout=StringIO(),
            )
            self.assertEqual(Recipe.objects.count(), 17)
            self.assertEqual(SharedRecipe.objects.count(), 8)
            self.assertTrue(
                Recipe.objects.filter(
                    owner=owner, client_id="keep-existing", title="Keep me"
                ).exists()
            )

    def test_private_recipe_discussion_lookup_is_owner_scoped(self):
        from .models import SharedRecipe

        owner = get_user_model().objects.create_user("publication-owner")
        other = get_user_model().objects.create_user("publication-other")
        SharedRecipe.objects.create(
            owner=owner, source_id=RECIPE["id"], recipe=deepcopy(RECIPE)
        )
        client = APIClient()
        self.assertEqual(
            client.get("/api/my-publication/?source=test-pasta").status_code, 403
        )
        client.force_authenticate(other)
        self.assertIsNone(
            client.get("/api/my-publication/?source=test-pasta").data["publication"]
        )
        client.force_authenticate(owner)
        self.assertIsNotNone(
            client.get("/api/my-publication/?source=test-pasta").data["publication"]
        )

    def test_text_quantities_and_photo_credits_survive_word_round_trip(self):
        from .recipe_documents import word_document, read_word

        data = deepcopy(RECIPE)
        data["ingredients"][0]["quantityText"] = "1/3–1/2 cup"
        data["photoCredits"] = [
            {
                "author": "Example photographer",
                "source": "https://example.com/photo",
                "license": "CC BY 4.0",
                "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            }
        ]
        restored = read_word(word_document([data]))[0]
        self.assertEqual(restored["ingredients"][0]["quantityText"], "1/3–1/2 cup")
        self.assertEqual(restored["photoCredits"], data["photoCredits"])


class OriginalWordingDocumentTests(TestCase):
    def test_all_original_instruction_text_and_sections_survive_word_round_trip(self):
        import json
        from pathlib import Path
        from .recipe_documents import word_document, read_word
        from .serializers import RecipeSerializer

        source = Path(__file__).with_name("seed_recipes.json")
        recipes = json.loads(source.read_text())
        restored = read_word(word_document(recipes))
        self.assertEqual(len(restored), 16)
        self.assertEqual(
            [len(r["steps"]) for r in restored],
            [36, 20, 8, 7, 12, 4, 13, 8, 15, 9, 20, 13, 15, 13, 21, 11],
        )
        for original, imported in zip(recipes, restored):
            self.assertEqual(imported["steps"], original["steps"], original["title"])
            self.assertEqual(
                [i["name"] for i in imported["ingredients"]],
                [i["name"] for i in original["ingredients"]],
            )
            validator = RecipeSerializer(data=original)
            self.assertTrue(validator.is_valid(), validator.errors)


class HostingConfigurationTests(SimpleTestCase):
    def config(self, **env):
        import os
        import runpy
        from pathlib import Path
        from unittest.mock import patch

        values = {
            "DJANGO_DEBUG": "0",
            "DJANGO_SECRET_KEY": "test-only-not-a-real-production-secret-1234567890",
            **env,
        }
        with patch.dict(os.environ, values, clear=True):
            return runpy.run_path(
                str(Path(__file__).resolve().parents[1] / "config" / "settings.py")
            )

    def test_render_requires_a_persistent_database(self):
        from django.core.exceptions import ImproperlyConfigured

        with self.assertRaises(ImproperlyConfigured):
            self.config(RENDER="true")

    def test_render_database_url_and_https_proxy(self):
        result = self.config(
            RENDER="true",
            RENDER_EXTERNAL_HOSTNAME="mise-test.onrender.com",
            DATABASE_URL="postgresql://mise:p%40ss@example.com:5432/mise?sslmode=require",
        )
        database = result["DATABASES"]["default"]
        self.assertEqual(database["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual(database["PASSWORD"], "p@ss")
        self.assertEqual(database["OPTIONS"]["sslmode"], "require")
        self.assertIn("mise-test.onrender.com", result["ALLOWED_HOSTS"])
        self.assertIn("https://mise-test.onrender.com", result["CSRF_TRUSTED_ORIGINS"])
        self.assertEqual(
            result["SECURE_PROXY_SSL_HEADER"], ("HTTP_X_FORWARDED_PROTO", "https")
        )

    def test_production_url_rejects_non_postgres_and_disabled_tls(self):
        from django.core.exceptions import ImproperlyConfigured

        for url in ("sqlite:///local.db", "postgresql://host/mise?sslmode=disable"):
            with self.assertRaises(ImproperlyConfigured):
                self.config(DATABASE_URL=url)

    def test_trusted_proxy_is_not_enabled_for_other_hosts(self):
        self.assertNotIn("SECURE_PROXY_SSL_HEADER", self.config())


class HostingHealthTests(TestCase):
    def test_health_is_read_only_and_does_not_require_signin(self):
        self.assertEqual(self.client.get("/health/").json(), {"status": "ok"})
        self.assertEqual(self.client.post("/health/").status_code, 405)

    def test_health_reports_database_failure_without_details(self):
        from django.db import DatabaseError
        from unittest.mock import patch

        with patch(
            "kitchen.views.connection.cursor",
            side_effect=DatabaseError("private database details"),
        ):
            response = self.client.get("/health/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"status": "unavailable"})
