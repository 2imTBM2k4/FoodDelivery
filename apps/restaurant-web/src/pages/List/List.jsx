import React, { useEffect, useState, useContext } from "react";
import { createPortal } from "react-dom";
import { AuthContext } from "../../context/AuthContext";
import { useBranch } from "../../context/BranchContext";
import { useNavigate, useSearchParams } from "react-router-dom";
import "./List.css";
import axios from "axios";
import { notificationService } from "@food-delivery/web-ui/utils/toast";
import EditProduct from "../Products/EditProduct";
import { Pencil, Trash2, Search, X, Plus, Power, Info } from "lucide-react";
import Add from "../Add/Add";
import { formatVND } from "@food-delivery/web-ui/utils/money";

const List = ({ url }) => {
  const [list, setList] = useState([]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  // Deleting a dish also drops its image, so it asks first.
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [changingAvailability, setChangingAvailability] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(() => searchParams.get("add") === "1");
  const { user } = useContext(AuthContext);
  const { currentBranch, selectedBranchId, branches, merchant } = useBranch();
  const navigate = useNavigate();

  const merchantType = merchant?.type || user?.merchantType || "individual";
  const isBrandOwner = (user?.role === "merchant_owner" || user?.role === "admin") && merchantType === "brand";
  const isBranchManager = user?.role === "branch_manager";
  const targetBranchId = isBranchManager
    ? currentBranch?._id || branches[0]?._id
    : selectedBranchId && selectedBranchId !== "all"
    ? selectedBranchId
    : null;

  useEffect(() => {
    if (!user) {
      notificationService.warning(
        "Vui lÃ²ng Ä‘Äƒng nháº­p",
        "Báº¡n cáº§n Ä‘Äƒng nháº­p Ä‘á»ƒ quáº£n lÃ½ thá»±c Ä‘Æ¡n mÃ³n Äƒn.",
        { audience: "restaurant", key: "food-list-login-required" }
      );
      navigate("/login");
      return;
    }
    fetchList();
  }, [user, targetBranchId]);

  const fetchList = async () => {
    const token = localStorage.getItem("token");
    if (!token || !user) {
      notificationService.warning(
        "PhiÃªn Ä‘Äƒng nháº­p háº¿t háº¡n",
        "Vui lÃ²ng Ä‘Äƒng nháº­p láº¡i Ä‘á»ƒ xem danh sÃ¡ch mÃ³n Äƒn.",
        { audience: "restaurant", key: "food-list-auth-expired" }
      );
      navigate("/login");
      return;
    }

    try {
      const requestUrl = targetBranchId
        ? `${url}/api/food/list?branchId=${targetBranchId}`
        : `${url}/api/food/list`;
      const response = await axios.get(requestUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.data.success) {
        setList(response.data.data);
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ táº£i danh sÃ¡ch mÃ³n",
          response.data.message || "Vui lÃ²ng kiá»ƒm tra láº¡i káº¿t ná»‘i.",
          {
            audience: "restaurant",
            priority: "high",
            key: "food-list-load",
            actions: [{ label: "Thá»­ láº¡i", onClick: fetchList }],
          }
        );
      }
    } catch (error) {
      console.error("Fetch list error:", error);
      if (error.response?.status === 403) {
        notificationService.warning(
          "TÃ i khoáº£n chÆ°a Ä‘Æ°á»£c kÃ­ch hoáº¡t",
          "TÃ i khoáº£n cá»§a báº¡n cÃ³ thá»ƒ Ä‘ang chá» admin phÃª duyá»‡t.",
          { audience: "restaurant", key: "food-list-pending-approval" }
        );
        localStorage.removeItem("token");
        navigate("/login");
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ táº£i danh sÃ¡ch mÃ³n",
          "Lá»—i káº¿t ná»‘i mÃ¡y chá»§ khi láº¥y danh sÃ¡ch mÃ³n Äƒn.",
          {
            audience: "restaurant",
            priority: "high",
            persistent: true,
            duration: 0,
            key: "food-list-load",
            actions: [{ label: "Thá»­ láº¡i", onClick: fetchList }],
          }
        );
      }
    }
  };

  const confirmRemove = async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      notificationService.warning(
        "PhiÃªn Ä‘Äƒng nháº­p háº¿t háº¡n",
        "Vui lÃ²ng Ä‘Äƒng nháº­p láº¡i Ä‘á»ƒ thá»±c hiá»‡n thao tÃ¡c xÃ³a mÃ³n.",
        { audience: "restaurant", key: "food-remove-auth-expired" }
      );
      return;
    }
    if (!pendingDelete || deleting) return;

    const foodId = pendingDelete._id;
    setDeleting(true);
    try {
      const response = await axios.post(
        `${url}/api/food/remove`,
        { id: foodId },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (response.data.success) {
        notificationService.success(response.data.message || "ÄÃ£ xÃ³a mÃ³n Äƒn thÃ nh cÃ´ng", undefined, { audience: "restaurant" });
        await fetchList();
      } else {
        notificationService.error(
          "KhÃ´ng thá»ƒ xÃ³a mÃ³n Äƒn",
          response.data.message || "Lá»—i khi xÃ³a mÃ³n khá»i thá»±c Ä‘Æ¡n. Vui lÃ²ng thá»­ láº¡i.",
          {
            audience: "restaurant",
            priority: "high",
            key: `food-remove-${foodId}`,
          }
        );
      }
    } catch (error) {
      console.error("Remove food error:", error);
      notificationService.error(
        "KhÃ´ng thá»ƒ xÃ³a mÃ³n Äƒn",
        error.response?.data?.message || "Lá»—i khi xÃ³a mÃ³n khá»i thá»±c Ä‘Æ¡n. Vui lÃ²ng thá»­ láº¡i.",
        {
          audience: "restaurant",
          priority: "high",
          key: `food-remove-${foodId}`,
        }
      );
    } finally {
      // Always clear the target, or the next delete could hit the wrong dish.
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const editFood = (product) => {
    setEditingProduct(product);
  };

  const toggleAvailability = async (item) => {
    const token = localStorage.getItem("token");
    if (!token || changingAvailability) return;
    setChangingAvailability(item._id);

    if (isBranchManager) {
      if (!targetBranchId) {
        notificationService.warning(
          "ChÆ°a xÃ¡c Ä‘á»‹nh chi nhÃ¡nh",
          "KhÃ´ng tÃ¬m tháº¥y thÃ´ng tin chi nhÃ¡nh quáº£n lÃ½.",
          { audience: "restaurant" }
        );
        setChangingAvailability("");
        return;
      }
      const isCurrentlyAvail = item.isBranchAvailable !== false && !item.isSoldOutAtBranch;
      const nextState = !isCurrentlyAvail;
      try {
        const response = await axios.patch(
          `${url}/api/food/${item._id}/branch-availability`,
          { branchId: targetBranchId, isAvailable: nextState },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.data.success) throw new Error(response.data.message);
        setList((current) =>
          current.map((food) =>
            food._id === item._id
              ? { ...food, isBranchAvailable: nextState, isSoldOutAtBranch: !nextState }
              : food
          )
        );
        notificationService.success(
          nextState ? "ÄÃ£ báº­t mÃ³n táº¡i chi nhÃ¡nh" : "ÄÃ£ chuyá»ƒn sang táº¡m háº¿t táº¡i chi nhÃ¡nh",
          undefined,
          { audience: "restaurant", key: `food-avail-success-${item._id}` }
        );
      } catch (error) {
        notificationService.error(
          "KhÃ´ng thá»ƒ cáº­p nháº­t tráº¡ng thÃ¡i mÃ³n",
          error.response?.data?.message || error.message || "Lá»—i khi cáº­p nháº­t.",
          { audience: "restaurant", priority: "high", key: `food-avail-${item._id}` }
        );
      } finally {
        setChangingAvailability("");
      }
    } else {
      try {
        const response = await axios.patch(
          `${url}/api/food/${item._id}/availability`,
          { isAvailable: item.isAvailable === false },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!response.data.success) throw new Error(response.data.message);
        setList((current) =>
          current.map((food) =>
            food._id === item._id ? { ...food, isAvailable: response.data.food.isAvailable } : food
          )
        );
        const successMsg = isBrandOwner
          ? (item.isAvailable === false ? "MÃ³n Äƒn Ä‘Ã£ báº­t bÃ¡n toÃ n chuá»—i" : "MÃ³n Äƒn Ä‘Ã£ chuyá»ƒn sang háº¿t hÃ ng toÃ n chuá»—i")
          : (item.isAvailable === false ? "MÃ³n Äƒn Ä‘Ã£ báº­t bÃ¡n" : "MÃ³n Äƒn Ä‘Ã£ chuyá»ƒn sang háº¿t hÃ ng");
        notificationService.success(
          successMsg,
          undefined,
          { audience: "restaurant", key: `food-avail-success-${item._id}` }
        );
      } catch (error) {
        notificationService.error(
          "KhÃ´ng thá»ƒ cáº­p nháº­t tráº¡ng thÃ¡i mÃ³n",
          error.response?.data?.message || error.message || "KhÃ´ng thá»ƒ cáº­p nháº­t tráº¡ng thÃ¡i bÃ¡n.",
          {
            audience: "restaurant",
            priority: "high",
            key: `food-avail-${item._id}`,
          }
        );
      } finally {
        setChangingAvailability("");
      }
    }
  };

  const closeEditModal = () => {
    setEditingProduct(null);
  };

  const closeAddModal = () => {
    setAddOpen(false);
    setSearchParams({});
  };

  const handleProductAdded = async () => {
    closeAddModal();
    await fetchList();
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (editingProduct) closeEditModal();
        if (addOpen) closeAddModal();
        if (pendingDelete && !deleting) setPendingDelete(null);
      }
    };
    if (editingProduct || addOpen || pendingDelete) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [editingProduct, addOpen, pendingDelete, deleting]);

  const getImgSrc = (img) => {
    if (!img) return "/placeholder.jpg";
    return img.startsWith("http") ? img : `${url}/images/${img}`;
  };

  const categories = [...new Set(list.map((item) => item.category))].filter(Boolean);

  const query = search.trim().toLowerCase();
  const visible = list.filter((item) => {
    const matchesCategory = category === "All" || item.category === category;
    const matchesQuery =
      !query ||
      item.name?.toLowerCase().includes(query) ||
      item.description?.toLowerCase().includes(query);
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="list-page">
      <div className="list-header">
        <div>
          <h1 className="list-title">Menu Items</h1>
          <p className="list-subtitle">Manage your restaurant menu</p>
        </div>
        {!isBranchManager && (
          <button className="add-item-btn" onClick={() => { setAddOpen(true); setSearchParams({ add: "1" }); }}>
            <Plus size={17} aria-hidden="true" /> Add Item
          </button>
        )}
      </div>

      {isBranchManager && (
        <div className="list-role-banner">
          <Info size={18} />
          <span>
            <strong>Thá»±c Ä‘Æ¡n chi nhÃ¡nh {currentBranch?.name ? `(${currentBranch.name})` : ""}:</strong> Danh má»¥c vÃ  giÃ¡ do chá»§ thÆ°Æ¡ng hiá»‡u quáº£n lÃ½ táº­p trung. Quáº£n lÃ½ chi nhÃ¡nh cÃ³ quyá»n <strong>báº­t / táº¯t tráº¡ng thÃ¡i mÃ³n</strong> táº¡i chi nhÃ¡nh khi táº¡m háº¿t nguyÃªn liá»‡u.
          </span>
        </div>
      )}

      <div className="list-filters">
        <div className="list-search">
          <Search size={18} className="list-search-icon" />
          <input
            type="text"
            className="list-search-input"
            placeholder="Search dishes by name or descriptionâ€¦"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search dishes"
          />
          {search && (
            <button
              type="button"
              className="list-search-clear"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="list-chips">
            {["All", ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`list-chip ${category === cat ? "active" : ""}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="list-card">
        <div className="list-table">
          <div className="list-table-format title">
            <b>Image</b>
            <b>Name</b>
            <b>Category</b>
            <b>Price</b>
            <b>Availability</b>
            <b>Actions</b>
          </div>
          {visible.length === 0 ? (
            <div className="list-empty">
              <p>
                {list.length === 0
                  ? "No menu items yet. Add your first item to get started."
                  : "No dishes match this search or category."}
              </p>
            </div>
          ) : (
            visible.map((item, index) => (
              <div key={index} className="list-table-format">
                <img
                  src={getImgSrc(item.image)}
                  alt={item.name}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = "/placeholder.jpg";
                  }}
                />
                <p className="item-name">{item.name}</p>
                <span className="category-badge">{item.category}</span>
                <p className="item-price">{formatVND(item.price)}</p>
                {isBranchManager ? (
                  item.isAvailable === false ? (
                    <button
                      type="button"
                      className="availability-toggle sold-out"
                      disabled={true}
                      title="Chá»§ thÆ°Æ¡ng hiá»‡u Ä‘Ã£ táº¯t mÃ³n nÃ y trÃªn toÃ n chuá»—i"
                    >
                      <Power size={15} aria-hidden="true" />
                      <span>Háº¿t hÃ ng toÃ n chuá»—i</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`availability-toggle ${
                        item.isBranchAvailable === false || item.isSoldOutAtBranch ? "sold-out" : ""
                      }`}
                      onClick={() => toggleAvailability(item)}
                      disabled={changingAvailability === item._id}
                      aria-pressed={item.isBranchAvailable !== false && !item.isSoldOutAtBranch}
                      title="Báº¥m Ä‘á»ƒ báº­t/táº¯t mÃ³n táº¡i chi nhÃ¡nh cá»§a báº¡n"
                    >
                      <Power size={15} aria-hidden="true" />
                      <span>
                        {changingAvailability === item._id
                          ? "Savingâ€¦"
                          : item.isBranchAvailable === false || item.isSoldOutAtBranch
                          ? "Táº¡m háº¿t táº¡i CN"
                          : "Äang bÃ¡n táº¡i CN"}
                      </span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    className={`availability-toggle ${item.isAvailable === false ? "sold-out" : ""}`}
                    onClick={() => toggleAvailability(item)}
                    disabled={changingAvailability === item._id}
                    aria-pressed={item.isAvailable !== false}
                  >
                    <Power size={15} aria-hidden="true" />
                    <span>
                      {changingAvailability === item._id
                        ? "Savingâ€¦"
                        : item.isAvailable === false
                        ? "Sold out"
                        : "Available"}
                    </span>
                  </button>
                )}
                <div className="actions">
                  {isBranchManager ? (
                    <span style={{ color: "#94a3b8", fontSize: "12px", fontStyle: "italic" }}>Chá»‰ xem</span>
                  ) : (
                    <>
                      <button
                        onClick={() => editFood(item)}
                        className="action-btn action-btn--edit"
                        title="Edit"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        onClick={() => setPendingDelete(item)}
                        className="action-btn action-btn--delete"
                        title="Remove"
                      >
                        <Trash2 size={15} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {pendingDelete && createPortal(
        <div
          className="edit-modal"
          onClick={() => !deleting && setPendingDelete(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Remove dish"
        >
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Remove dish</h3>
              <span className="close" onClick={() => setPendingDelete(null)}>
                &times;
              </span>
            </div>
            <p className="remove-dialog-lead">
              Remove <strong>{pendingDelete.name}</strong> from your menu? Its
              photo is deleted too and this can't be undone.
            </p>
            <div className="modal-buttons">
              <button
                type="button"
                className="cancel-btn"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
              >
                Keep it
              </button>
              <button
                type="button"
                className="action-btn--delete remove-confirm-btn"
                onClick={confirmRemove}
                disabled={deleting}
              >
                {deleting ? "Removingâ€¦" : "Remove dish"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {editingProduct && createPortal(
        <div
          className="edit-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Edit menu item"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditModal();
          }}
        >
          <div className="modal-content list-add-modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header list-add-modal-header">
              <h3>Edit menu item</h3>
              <button
                type="button"
                className="close"
                aria-label="Close edit item form"
                onClick={closeEditModal}
              >
                Ã—
              </button>
            </div>
            <EditProduct
              url={url}
              product={editingProduct}
              onClose={closeEditModal}
              onUpdate={fetchList}
            />
          </div>
        </div>,
        document.body
      )}
      {addOpen && createPortal(
        <div
          className="edit-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Add menu item"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAddModal();
          }}
        >
          <div className="modal-content list-add-modal" onMouseDown={(event) => event.stopPropagation()}>
            <div className="modal-header list-add-modal-header">
              <h3>Add menu item</h3>
              <button type="button" className="close" aria-label="Close add item form" onClick={closeAddModal}>Ã—</button>
            </div>
            <Add url={url} onSuccess={handleProductAdded} />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default List;
