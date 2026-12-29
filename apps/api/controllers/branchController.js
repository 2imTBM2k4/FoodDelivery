import * as branchService from "../services/branchService.js";
import * as branchRepo from "../repositories/branchRepository.js";

export const managed = async (req, res, next) => {
  try {
    res.json({ success: true, code: "MANAGED_BRANCHES", data: await branchService.listManagedBranches(req.user) });
  } catch (error) { next(error); }
};

export const myBranches = managed;

export const adminList = async (req, res, next) => {
  try {
    const { merchantId, status, q, ...options } = req.query;
    const filter = {
      ...(merchantId && { merchantId }),
      ...(status && { status }),
    };
    const result = await branchRepo.findAll(filter, { ...options, q: q ? q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "" });
    res.json({ success: true, code: "ADMIN_BRANCHES", ...result });
  } catch (error) { next(error); }
};

export const nearby = async (req, res) => {
  try {
    const { lat, lng, radius, limit } = req.query;
    const results = await branchService.resolveNearestBranches({
      lat,
      lng,
      radiusKm: radius,
      limit,
    });
    res.json({
      success: true,
      data: results,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const listByMerchant = async (req, res) => {
  try {
    const {
      merchantId,
      status,
      q,
      page,
      limit,
      sortBy,
      order,
    } = req.query;
    const result = await branchService.listBranches({
      merchantId,
      status,
      q,
      ...(page && { page: parseInt(page, 10) }),
      ...(limit && { limit: parseInt(limit, 10) }),
      sortBy,
      order,
    });
    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const getById = async (req, res) => {
  try {
    const branch = await branchRepo.findById(req.params.id);
    if (!branch) {
      return res
        .status(404)
        .json({ success: false, message: "Chi nhánh không tồn tại" });
    }
    res.json({
      success: true,
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const create = async (req, res) => {
  try {
    const merchantId = req.body.merchantId;
    const branch = await branchService.createBranch(
      merchantId,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      message: "Tạo chi nhánh mới thành công",
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const update = async (req, res) => {
  try {
    const branch = await branchService.updateBranch(
      req.params.id,
      req.body,
      req.user
    );
    res.json({
      success: true,
      message: "Cập nhật chi nhánh thành công",
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const setOpenState = async (req, res) => {
  try {
    const branch = await branchService.setBranchOpenState(
      req.params.id,
      req.body.isOpen,
      req.user
    );
    res.json({
      success: true,
      message: req.body.isOpen
        ? "Mở cửa chi nhánh thành công"
        : "Đóng cửa chi nhánh thành công",
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const remove = async (req, res) => {
  try {
    const result = await branchService.deleteBranch(req.params.id, req.user);
    res.json(result);
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const lock = async (req, res) => {
  try {
    const branch = await branchService.lockBranch(
      req.params.id,
      req.body.isLocked,
      req.user,
      req.body.reason
    );
    res.json({
      success: true,
      message: req.body.isLocked
        ? "Khóa chi nhánh thành công"
        : "Mở khóa chi nhánh thành công",
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const assignManagers = async (req, res) => {
  try {
    const branch = await branchService.assignBranchManagers(
      req.params.id,
      req.body.userIds,
      req.user
    );
    res.json({
      success: true,
      message: "Gán quản lý chi nhánh thành công",
      data: branch,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};

export const createManager = async (req, res) => {
  try {
    const result = await branchService.createAndAssignBranchManager(
      req.params.id,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      message: "Tạo tài khoản và bổ nhiệm quản lý chi nhánh thành công",
      data: result,
    });
  } catch (error) {
    res
      .status(error.statusCode || 500)
      .json({ success: false, message: error.message });
  }
};
