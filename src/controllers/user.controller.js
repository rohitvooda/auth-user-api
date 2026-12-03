import {
  changePasswordService,
  deleteOwnAccountService,
  updateProfileService,
} from "../services/user.service.js";

export const getMyProfile = (req, res) =>
  res.status(200).json({ success: true, data: { user: req.auth.user } });

export const updateMyProfile = async (req, res, next) => {
  try {
    const user = await updateProfileService(req.auth.userId, req.body);
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

export const changeMyPassword = async (req, res, next) => {
  try {
    const user = await changePasswordService(req.auth.userId, req.body);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteMyAccount = async (req, res, next) => {
  try {
    const user = await deleteOwnAccountService(req.auth.userId, req.body.password);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Password is incorrect",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Account deleted successfully",
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};
