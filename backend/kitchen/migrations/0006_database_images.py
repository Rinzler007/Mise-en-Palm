from pathlib import Path
import mimetypes
from django.conf import settings
from django.db import migrations, models


def import_images(apps, schema_editor):
    Photo = apps.get_model("kitchen", "Photo")
    Asset = apps.get_model("kitchen", "ImageAsset")
    alias = schema_editor.connection.alias
    referenced = set()
    for photo in Photo.objects.using(alias).all().iterator():
        if not photo.file.name:
            raise RuntimeError(f"Photo {photo.pk} has no source file.")
        with photo.file.open("rb") as source:
            raw = source.read()
        if not raw:
            raise RuntimeError(f"Photo {photo.pk} is empty.")
        photo.data = raw
        photo.legacy_path = photo.file.name
        photo.content_type = "image/jpeg"
        photo.save(using=alias, update_fields=["data", "legacy_path", "content_type"])
        referenced.add(photo.file.name)
    media = Path(settings.MEDIA_ROOT)
    if media.exists():
        for path in media.rglob("*"):
            if path.is_file():
                relative = path.relative_to(media).as_posix()
                if relative not in referenced:
                    Asset.objects.using(alias).update_or_create(
                        key=f"legacy:{relative}",
                        defaults={
                            "data": path.read_bytes(),
                            "content_type": mimetypes.guess_type(path.name)[0]
                            or "application/octet-stream",
                        },
                    )
    samples = settings.BASE_DIR / "recipe_samples"
    if samples.exists():
        for path in samples.iterdir():
            if path.is_file() and path.suffix.lower() in {
                ".jpg",
                ".jpeg",
                ".png",
                ".webp",
                ".svg",
                ".gif",
            }:
                Asset.objects.using(alias).update_or_create(
                    key=f"sample:{path.name}",
                    defaults={
                        "data": path.read_bytes(),
                        "content_type": mimetypes.guess_type(path.name)[0]
                        or "application/octet-stream",
                    },
                )


class Migration(migrations.Migration):
    dependencies = [("kitchen", "0005_recipe_photo_credits")]
    operations = [
        migrations.AddField(
            model_name="photo",
            name="data",
            field=models.BinaryField(default=bytes),
            preserve_default=False,
        ),
        migrations.AddField(
            model_name="photo",
            name="content_type",
            field=models.CharField(default="image/jpeg", max_length=100),
        ),
        migrations.AddField(
            model_name="photo",
            name="legacy_path",
            field=models.CharField(blank=True, default="", max_length=1000),
        ),
        migrations.CreateModel(
            name="ImageAsset",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("key", models.CharField(max_length=1000, unique=True)),
                ("data", models.BinaryField()),
                ("content_type", models.CharField(max_length=100)),
            ],
        ),
        migrations.RunPython(import_images),
        migrations.RemoveField(model_name="photo", name="file"),
    ]
