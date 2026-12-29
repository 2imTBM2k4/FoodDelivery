import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import "./Orders.css";
import { assets } from "../../assets/assets";
import { formatVND } from "@food-delivery/web-ui/utils/money";

const Orders = ({ url }) => {
  const [orders, setOrders] = useState([]);

  const fetchAllOrders = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      notificationService.error(
        "Phiên đăng nhập đã hết hạn",
        "Vui lòng đăng nhập lại để tải danh sách đơn hàng.",
        { audience: "admin", key: "admin-orders-load-auth" }
      );
      return;
    }
    try {
      const response = await axios.get(url + "/api/order/list", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.data.success) {
        setOrders(response.data.data);
      } else {
        notificationService.error(
          "Không thể tải danh sách đơn hàng",
          response.data.message || "Vui lòng thử tải lại danh sách đơn hàng.",
          {
            audience: "admin",
            priority: "high",
            persistent: true,
            duration: 0,
            key: "admin-orders-load",
            actions: [{ label: "Thử lại", onClick: fetchAllOrders }],
          }
        );
      }
    } catch (error) {
      notificationService.error(
        "Không thể tải danh sách đơn hàng",
        error.response?.data?.message || "Vui lòng thử tải lại danh sách đơn hàng.",
        {
          audience: "admin",
          priority: "high",
          persistent: true,
          duration: 0,
          key: "admin-orders-load",
          actions: [{ label: "Thử lại", onClick: fetchAllOrders }],
        }
      );
    }
  }, [url]);

  useEffect(() => {
    fetchAllOrders();
  }, [fetchAllOrders]);

  return (
    <div className="order add">
      <h3>Order History (All)</h3>
      <div className="order-list">
        {orders.map((order) => (
          <div key={order._id} className="order-item">
            <p style={{ fontWeight: 700, color: "#1e293b", margin: "0 0 6px 0" }}>
              Đơn #{order.orderCode || order._id?.slice(-8)?.toUpperCase()}
            </p>
            <img src={assets.parcel_icon} alt="Order" />
            <div>
              <p className="order-item-food">
                {order.orderItems.map((item, idx) =>
                  idx === order.orderItems.length - 1
                    ? `${item.name} x ${item.quantity}`
                    : `${item.name} x ${item.quantity}, `
                )}
              </p>
              <p className="order-item-name">
                {order.shippingAddress?.fullName}
              </p>
              {order.restaurantId && (
                <p className="order-item-restaurant">
                  Restaurant: {order.restaurantId.name}
                </p>
              )}
              <div className="order-item-address">
                <p>{order.shippingAddress?.address},</p>
                <p>
                  {order.shippingAddress?.city}, {order.shippingAddress?.state},{" "}
                  {order.shippingAddress?.country},{" "}
                  {order.shippingAddress?.zipCode}
                </p>
              </div>
              <p className="order-item-phone">{order.shippingAddress?.phone}</p>
            </div>
            <p>Items: {order.orderItems.length}</p>
            <p>{formatVND(order.totalPrice)}</p>
            <p>Status: {order.orderStatus}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Orders;
