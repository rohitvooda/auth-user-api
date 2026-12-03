import {
  deleteUserByAdminService,
  getUserByIdService,
  listUsersService,
  updateUserByAdminService,
} from "../services/admin.service.js";

export const listUsers = async (req, res, next) => {
  try {
    const result = await listUsersService(req.validatedQuery);
    return res.status(200).json({ success: true, data: result });
  } catch (error) { return next(error); }
};

export const getUserById = async (req, res, next) => {
  try {
    const user = await getUserByIdService(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    return res.status(200).json({ success: true, data: { user } });
  } catch (error) { return next(error); }
};

export const updateUserByAdmin = async (req, res, next) => {
  try {
    const user = await updateUserByAdminService(req.params.id, req.body);
    return res.status(200).json({ success: true, message: "User updated successfully", data: { user } });
  } catch (error) { return next(error); }
};

export const deleteUserByAdmin = async (req, res, next) => {
  try {
    if (req.params.id === req.auth.userId) {
      return res.status(400).json({ success: false, message: "Administrators cannot delete their own account here" });
    }
    const user = await deleteUserByAdminService(req.params.id);
    return res.status(200).json({ success: true, message: "User deleted successfully", data: { user } });
  } catch (error) { return next(error); }
};
