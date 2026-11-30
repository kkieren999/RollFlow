from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("accounts", "0023_school_setup_profile"),
    ]
    operations = [
        migrations.CreateModel(
            name="ExternalStaffBinding",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("issuer", models.CharField(max_length=255)),
                ("subject", models.CharField(max_length=255)),
                ("approved_at", models.DateTimeField(auto_now_add=True)),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="external_staff_binding", to=settings.AUTH_USER_MODEL)),
                ("approved_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("revoked_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="+", to=settings.AUTH_USER_MODEL)),
            ],
            options={"constraints": [
                models.UniqueConstraint(fields=["issuer", "subject"], name="unique_external_staff_identity"),
                models.CheckConstraint(condition=models.Q(revoked_at__isnull=True, revoked_by__isnull=True)
                                       | models.Q(revoked_at__isnull=False, revoked_by__isnull=False),
                                       name="external_binding_revocation_pair"),
            ]},
        ),
    ]
