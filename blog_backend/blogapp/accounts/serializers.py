import re

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from .models import Profile

User = get_user_model()  # Our custom user (accounts.user) is retrieved automatically.


# ============================================================
# 1) Profile Serializer: Profile data in JSON format
# ============================================================
class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["phone", "bio", "created_at", "updated_at"]
        read_only_fields = ["created_at", "updated_at"]


# ============================================================
# 2) USER SERIALIZER: /me endpoint's response
# ============================================================
class UserSerializer(serializers.ModelSerializer):
    profile = ProfileSerializer(read_only=True)  # Nested: The profile will also be included within the user.

    class Meta:
        model = User
        # The password is intentionally omitted here: it should never be included in the response.
        fields = ["id", "email", "first_name", "last_name", "date_joined", "profile"]
        read_only_fields = ["id", "email", "date_joined"]


# ============================================================
# 3) REGISTER SERIALIZER: create a new account
# ============================================================
class RegisterSerializer(serializers.ModelSerializer):
    # We explicitly declared the email so that we could perform a case-insensitive duplicate check.
    email = serializers.EmailField(max_length=255)

    # Write_only = To be included in the input only; never to be sent back in the response.
    password = serializers.CharField(
        write_only=True,
        min_length=8,
        max_length=128,
        style={"input_type": "password"},
    )
    password2 = serializers.CharField(
        write_only=True,
        style={"input_type": "password"},
    )

    class Meta:
        model = User
        fields = ["email", "first_name", "last_name", "password", "password2"]

    def validate_email(self, value):
        """Field-level check: function ka naam validate_<fieldname> hona chahiye."""
        value = value.strip().lower()
        # iexact = case-insensitive match (Rahul@x.com and Rahul@x.com will be considered the same)
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("Is email se account pehle se bana hua hai.")
        return value

    def validate(self, attrs):
        """Object-level check: jab ek se zyada fields ko saath compare karna ho."""
        if attrs["password"] != attrs["password2"]:
            raise serializers.ValidationError({"password2": "Dono passwords match nahi karte."})

        # Django's password validators (common passwords, numeric-only, similar to email, etc.)
        # We provide an unsaved User object so that the "password is similar to email" check can run
        temp_user = User(
            email=attrs["email"],
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            validate_password(attrs["password"], user=temp_user)
        except DjangoValidationError as e:
            # It is necessary to convert Django errors into DRF errors; otherwise, a 500 error will occur.
            raise serializers.ValidationError({"password": list(e.messages)})

        return attrs

    def create(self, validated_data):
        validated_data.pop("password2")  # This isn't a DB field; remove it.
        password = validated_data.pop("password")
        # create_user hashes the password (plain text is never saved)
        return User.objects.create_user(password=password, **validated_data)


# ============================================================
# 4) LOGIN SERIALIZER: verify email + password 
# ============================================================
class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        email = attrs["email"].strip().lower()

        user = authenticate(
            request=self.context.get("request"),
            email=email,
            password=attrs["password"],
        )

        # Whether the email or the password is incorrect, the message remains the same. 
        # This prevents an attacker from determining which email is registered (protection against user enumeration).
        if user is None:
            raise serializers.ValidationError("Email ya password galat hai.")

        # authenticate() already returns None for inactive users;
        # this check is for extra safety (to provide protection even when a custom backend is used).
        if not user.is_active:
            raise serializers.ValidationError("Email ya password galat hai.")

        attrs["user"] = user  # In the view, it will be available via serializer.validated_data["user"]
        return attrs


# ============================================================
# 5) PROFILE UPDATE SERIALIZER: change first_name, last_name, phone, bio  
# ============================================================
class UpdateProfileSerializer(serializers.ModelSerializer):
    # source= Meaning of "profile.phone": This field is not on the user object; it is on user.profile.phone.
    phone = serializers.CharField(
        source="profile.phone", required=False, allow_blank=True, max_length=20
    )
    bio = serializers.CharField(
        source="profile.bio", required=False, allow_blank=True, max_length=500
    )

    class Meta:
        model = User
        # The email is not intentional: it cannot be changed from here.
        fields = ["first_name", "last_name", "phone", "bio"]

    def validate_first_name(self, value):
        return value.strip()

    def validate_last_name(self, value):
        return value.strip()

    def validate_phone(self, value):
        value = value.strip()
        # Spaces are allowed (phone is optional). Otherwise, only digits, '+', spaces, and '-' are permitted.
        if value and not re.fullmatch(r"\+?[0-9 \-]{7,20}", value):
            raise serializers.ValidationError("Sahi phone number daalein (jaise +91 98765 43210).")
        return value

    def validate_bio(self, value):
        return value.strip()

    @transaction.atomic  # Either both tables should be saved together, or neither should be saved.
    def update(self, instance, validated_data):
        # Due to source="profile.phone", the data comes in this format: {"profile": {"phone": "..."}}
        profile_data = validated_data.pop("profile", {})

        # 1) User fields (first_name, last_name)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()

        # 2) Profile fields (phone, bio). If there is no profile, create one.
        profile, _ = Profile.objects.get_or_create(user=instance)
        for field, value in profile_data.items():
            setattr(profile, field, value)
        profile.save()

        return instance