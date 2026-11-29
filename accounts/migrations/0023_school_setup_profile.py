from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0022_classroom_support")]
    operations = [
        migrations.CreateModel(
            name="SchoolSetupProfile",
            fields=[
                ("id", models.PositiveSmallIntegerField(default=1, editable=False, primary_key=True, serialize=False)),
                ("school_name", models.CharField(max_length=120)),
                ("academic_year", models.PositiveSmallIntegerField()),
                ("period_label", models.CharField(blank=True, max_length=80)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={"constraints": [models.CheckConstraint(condition=models.Q(id=1), name="single_school_setup_profile")]},
        ),
    ]
