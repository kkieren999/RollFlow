from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0024_external_staff_binding")]
    operations = [
        migrations.AddField(
            model_name="staffprofile",
            name="must_change_password",
            field=models.BooleanField(default=False),
        ),
    ]
