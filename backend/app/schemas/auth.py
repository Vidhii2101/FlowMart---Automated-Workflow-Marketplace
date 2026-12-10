from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=10)


class PublicUser(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str
    email_verified: bool = False
    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: PublicUser


class RegisterResponse(BaseModel):
    user: PublicUser
    message: str
    verification_email_sent: bool


class LoginChallengeResponse(BaseModel):
    otp_required: bool = True
    challenge_id: str
    email: str            # masked, e.g. jo****@gmail.com
    expires_in: int       # seconds the code stays valid
    resend_in: int        # seconds before a new code can be requested


class VerifyOtpRequest(BaseModel):
    challenge_id: str = Field(min_length=10, max_length=200)
    otp: str = Field(pattern=r"^\d{6}$")


class ResendOtpRequest(BaseModel):
    challenge_id: str = Field(min_length=10, max_length=200)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=10, max_length=200)


class ResendVerificationRequest(BaseModel):
    email: EmailStr
