"""Remove only files whose exact bytes have already been migrated to the database."""

from pathlib import Path
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from kitchen.models import Photo, ImageAsset


class Command(BaseCommand):
    help = "Verify migrated image bytes; optionally remove verified loose files."

    def add_arguments(self, parser):
        parser.add_argument("--remove-verified", action="store_true")

    def handle(self, *args, **options):
        candidates = []
        media = Path(settings.MEDIA_ROOT)
        photos = {
            p.legacy_path: bytes(p.data) for p in Photo.objects.exclude(legacy_path="")
        }
        if media.exists():
            for path in media.rglob("*"):
                if path.is_file():
                    relative = path.relative_to(media).as_posix()
                    data = photos.get(relative)
                    if data is None:
                        asset = ImageAsset.objects.filter(
                            key=f"legacy:{relative}"
                        ).first()
                        data = bytes(asset.data) if asset else None
                    candidates.append((path, data))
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
                    asset = ImageAsset.objects.filter(key=f"sample:{path.name}").first()
                    candidates.append((path, bytes(asset.data) if asset else None))
        for path, data in candidates:
            if data is None or path.read_bytes() != data:
                raise CommandError(
                    f"Database bytes do not match {path}. No files removed."
                )
        if options["remove_verified"]:
            for path, data in candidates:
                # Recheck immediately before removal as well as checking the entire batch first.
                if path.read_bytes() != data:
                    raise CommandError(f"File changed during cleanup: {path}")
                path.unlink()
            self.stdout.write(
                self.style.SUCCESS(
                    f"Removed {len(candidates)} verified files; all bytes remain in the database."
                )
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Verified {len(candidates)} files against database bytes. No files removed."
                )
            )
