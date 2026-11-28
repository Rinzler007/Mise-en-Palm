from django.contrib import admin
from django.urls import path, include
from django.views.generic import TemplateView
from rest_framework.routers import DefaultRouter
from kitchen import views, community, recipe_documents, photos

router = DefaultRouter()
router.register("recipes", views.RecipeViewSet, basename="recipe")
urlpatterns = [
    path("health/", views.health_view),
    path("admin/", admin.site.urls),
    path("api/photos/", photos.upload_photo),
    path("media/photos/<uuid:photo_id>/", photos.photo_file),
    path("media/samples/<str:name>", photos.sample_file),
    path("assets/<str:name>", photos.sample_file),
    path("Mise-en-Palm/assets/<str:name>", photos.sample_file),
    path("api/auth/session/", views.session_view),
    path("api/auth/register/", views.register_view),
    path("api/auth/login/", views.login_view),
    path("api/auth/logout/", views.logout_view),
    path("api/workspace/", views.workspace_view),
    path("api/profile/", community.my_profile),
    path("api/profiles/", community.search_profiles),
    path("api/my-publication/", views.my_publication),
    path("api/recipe-documents/export/", recipe_documents.export_recipes),
    path("api/recipe-documents/import/", recipe_documents.import_recipes),
    path("api/profiles/<int:user_id>/", community.public_profile),
    path("api/profiles/<int:user_id>/follow/", community.follow_author),
    path("api/shared-recipes/<uuid:recipe_id>/like/", community.like_recipe),
    path("api/shared-recipes/<uuid:recipe_id>/comments/", community.recipe_comments),
    path("api/comments/<int:comment_id>/", community.delete_comment),
    path("api/shared-recipes/", views.shared_recipes_view),
    path("api/shared-recipes/<uuid:recipe_id>/", views.shared_recipe_remove_view),
    path("api/", include(router.urls)),
    path("", TemplateView.as_view(template_name="index.html")),
]
