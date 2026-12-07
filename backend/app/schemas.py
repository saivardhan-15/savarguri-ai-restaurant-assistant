from typing import Optional

from pydantic import BaseModel, Field


# AUTHENTICATION REQUEST MODELS

class CustomerRegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=150)
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=20)


class CustomerLoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=150)
    password: str = Field(min_length=1, max_length=128)


# SAVED ADDRESS REQUEST MODELS

from typing import Literal


class AddressCreateRequest(BaseModel):
    label: Literal["Home", "Work", "Other"] = "Home"
    recipient_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=20)
    house_building: str = Field(min_length=2, max_length=150)
    street: str = Field(min_length=2, max_length=150)
    locality: str = Field(min_length=2, max_length=150)
    landmark: Optional[str] = Field(default=None, max_length=150)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    postal_code: str = Field(min_length=3, max_length=12)
    delivery_notes: Optional[str] = Field(default=None, max_length=500)
    is_default: bool = False


class AddressUpdateRequest(AddressCreateRequest):
    pass


# ORDER REQUEST MODELS

class OrderItemRequest(BaseModel):
    external_id: str = Field(min_length=1, max_length=100)
    quantity: int = Field(ge=1, le=50)


class OrderCreateRequest(BaseModel):
    customer_name: str = Field(min_length=2, max_length=100)
    customer_email: str = Field(min_length=5, max_length=150)
    customer_phone: str = Field(min_length=7, max_length=20)
    address_line: str = Field(min_length=5, max_length=250)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    postal_code: str = Field(min_length=3, max_length=12)
    delivery_notes: Optional[str] = Field(default=None, max_length=500)
    saved_address_id: Optional[int] = Field(default=None, ge=1)
    items: list[OrderItemRequest] = Field(min_length=1)


# CART REQUEST MODELS

class CartItemAddRequest(BaseModel):
    external_id: str = Field(min_length=1, max_length=100)
    quantity: int = Field(default=1, ge=1, le=50)


class CartItemUpdateRequest(BaseModel):
    quantity: int = Field(ge=1, le=50)


# CHAT REQUEST MODELS

class ChatConversationCreateRequest(BaseModel):
    title: str = Field(
        default="New Conversation",
        min_length=1,
        max_length=100
    )


class ChatMessageCreateRequest(BaseModel):
    content: str = Field(
        min_length=1,
        max_length=4000
    )


class ChatActionSaveRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    assistant_content: str = Field(min_length=1, max_length=4000)
