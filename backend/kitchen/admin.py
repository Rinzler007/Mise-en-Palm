from django.contrib import admin
from .models import Recipe, Workspace, ResearchEvent

admin.site.register([Recipe, Workspace, ResearchEvent])
