from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth_dependency import get_current_user, require_admin
from ..database.connection import get_db
from ..models.order import Order
from ..models.workflow import Workflow
from ..models.user import User
from ..schemas.order import AdminOrderResponse, OrderResponse

router = APIRouter(prefix="/orders", tags=["Orders"])


def serialize_order(order):
    return OrderResponse(
        id=order.id, workflow_id=order.workflow_id, workflow_name=order.workflow.name,
        amount=order.amount, status=order.status, created_at=order.created_at,
    )


@router.post("/workflows/{workflow_id}/purchase", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
def purchase_workflow(workflow_id: int, current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    workflow = db.query(Workflow).filter(Workflow.id == workflow_id).first()
    if not workflow or workflow.status != "published":
        raise HTTPException(status_code=404, detail="Workflow not found")
    existing = db.query(Order).filter(Order.user_id == current_user["user_id"], Order.workflow_id == workflow_id).first()
    if existing:
        return serialize_order(existing)
    order = Order(user_id=current_user["user_id"], workflow_id=workflow.id, amount=workflow.price, status="completed")
    db.add(order)
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/me", response_model=list[OrderResponse])
def my_orders(current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.user_id == current_user["user_id"]).order_by(Order.id.desc()).all()
    return [serialize_order(order) for order in orders]


@router.get("/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, current_user=Depends(get_current_user), db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id, Order.user_id == current_user["user_id"]).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return serialize_order(order)


admin_router = APIRouter(prefix="/admin/orders", tags=["Admin Orders"])


@admin_router.get("", response_model=list[AdminOrderResponse])
def all_orders(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    orders = db.query(Order).order_by(Order.id.desc()).all()
    return [AdminOrderResponse(
        id=order.id, workflow_id=order.workflow_id, workflow_name=order.workflow.name,
        amount=order.amount, status=order.status, created_at=order.created_at,
        user_id=order.user_id, buyer_name=order.user.name, buyer_email=order.user.email,
    ) for order in orders]


@admin_router.get("/stats")
def order_stats(db: Session = Depends(get_db), current_user=Depends(require_admin)):
    orders = db.query(Order).all()
    return {"total_orders": len(orders), "revenue": sum((order.amount for order in orders), 0)}
