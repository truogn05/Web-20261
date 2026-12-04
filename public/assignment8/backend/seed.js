require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Permission = require("./models/Permission");
const Role = require("./models/Role");
const User = require("./models/User");

const PERMISSIONS = [
  ["users:read", "Xem danh sách và chi tiết người dùng"],
  ["users:create", "Tạo người dùng"],
  ["users:update", "Sửa thông tin, khóa/mở khóa người dùng"],
  ["users:delete", "Xóa người dùng"],
  ["roles:read", "Xem role và quyền của role"],
  ["roles:create", "Tạo role"],
  ["roles:update", "Sửa role, thay bộ quyền của role"],
  ["roles:delete", "Xóa role"],
  ["roles:assign", "Gán / gỡ role cho người dùng"],
  ["permissions:read", "Xem danh mục quyền"],
].map(([code, description]) => ({
  code,
  resource: code.split(":")[0],
  action: code.split(":")[1],
  description,
}));

const ROLES = [
  {
    code: "super-admin",
    name: "Quản trị viên tối cao",
    description: "Toàn quyền hệ thống",
    isSystem: true,
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    code: "user-manager",
    name: "Quản lý người dùng",
    description: "Quản lý tài khoản và gán vai trò trong phạm vi quyền",
    isSystem: true,
    permissions: [
      "users:read",
      "users:create",
      "users:update",
      "roles:read",
      "roles:assign",
      "permissions:read",
    ],
  },
  {
    code: "auditor",
    name: "Kiểm toán viên",
    description: "Chỉ xem danh sách người dùng, vai trò và danh mục quyền",
    isSystem: true,
    permissions: ["users:read", "roles:read", "permissions:read"],
  },
  {
    code: "member",
    name: "Thành viên",
    description: "Vai trò mặc định cho người dùng mới, chỉ xem hồ sơ cá nhân",
    isSystem: true,
    permissions: [],
  },
  {
    code: "tro-giang",
    name: "Trợ giảng",
    description: "Vai trò tự tạo để hỗ trợ xem danh sách người dùng và vai trò",
    isSystem: false,
    permissions: ["users:read", "roles:read"],
  },
];

// TODO: Sinh viên cập nhật tên/email thành viên nhóm BTL và bạn cùng lớp thực tế trước khi seed lên Atlas
const USERS = [
  {
    email: "truong.nh235447@sis.hust.edu.vn",
    fullName: "Nguyễn Hữu Trường",
    phone: "+84912345678",
    password: "Admin@2026",
    roles: ["super-admin"],
  },
  // 4 tài khoản dành cho giảng viên kiểm tra bản online (Mục 1.2 trong báo cáo)
  {
    email: "gv.admin@sis.hust.edu.vn",
    fullName: "Giảng viên Quản trị",
    phone: "+84900000001",
    password: "GvAdmin@2026",
    roles: ["super-admin"],
  },
  {
    email: "gv.manager@sis.hust.edu.vn",
    fullName: "Giảng viên Quản lý",
    phone: "+84900000002",
    password: "GvManager@2026",
    roles: ["user-manager"],
  },
  {
    email: "gv.auditor@sis.hust.edu.vn",
    fullName: "Giảng viên Kiểm toán",
    phone: "+84900000003",
    password: "GvAuditor@2026",
    roles: ["auditor"],
  },
  {
    email: "gv.member@sis.hust.edu.vn",
    fullName: "Giảng viên Thành viên",
    phone: "+84900000004",
    password: "GvMember@2026",
    roles: ["member"],
  },
  // Thành viên nhóm BTL & các bạn cùng lớp (mẫu tham khảo để cập nhật dữ liệu thật)
  {
    email: "minh.nv235001@sis.hust.edu.vn",
    fullName: "Nguyễn Văn Minh",
    phone: "+84911111101",
    password: "Manager@2026",
    roles: ["user-manager"],
  },
  {
    email: "linh.tt235002@sis.hust.edu.vn",
    fullName: "Trần Thị Linh",
    phone: "+84911111102",
    password: "Auditor@2026",
    roles: ["auditor"],
  },
  {
    email: "hung.pv235003@sis.hust.edu.vn",
    fullName: "Phạm Văn Hưng",
    phone: "+84911111103",
    password: "Member@2026",
    roles: ["member", "tro-giang"],
  },
  {
    email: "an.nguyen235004@sis.hust.edu.vn",
    fullName: "Nguyễn Văn An",
    phone: "+84911111104",
    password: "Member@2026",
    roles: ["member"],
  },
  {
    email: "hoa.nguyen235005@sis.hust.edu.vn",
    fullName: "Nguyễn Thị Hoa",
    phone: "+84911111105",
    password: "Member@2026",
    roles: ["member"],
  },
  {
    email: "duc.lh235006@sis.hust.edu.vn",
    fullName: "Lê Hoàng Đức",
    phone: "+84911111106",
    password: "Member@2026",
    roles: ["member"],
  },
  {
    email: "trang.dt235007@sis.hust.edu.vn",
    fullName: "Đặng Thu Trang",
    phone: null,
    password: "Member@2026",
    roles: ["member"],
  },
];

/** Wipe existing collections and insert seed permissions, roles, and users. */
async function seedData() {
  await Promise.all([
    Permission.deleteMany({}),
    Role.deleteMany({}),
    User.deleteMany({}),
  ]);
  await Promise.all([Permission.init(), Role.init(), User.init()]);

  await Permission.insertMany(PERMISSIONS);
  const roles = await Role.insertMany(ROLES);
  const roleId = Object.fromEntries(roles.map((r) => [r.code, r._id]));

  const baseTime = Date.now();
  for (let i = 0; i < USERS.length; i += 1) {
    const u = USERS[i];
    const ts = new Date(baseTime - i * 60_000);
    await User.create({
      email: u.email,
      fullName: u.fullName,
      phone: u.phone ?? null,
      passwordHash: await bcrypt.hash(u.password, 10),
      roles: u.roles.map((code) => roleId[code]),
      createdAt: ts,
      updatedAt: ts,
    });
  }

  return {
    permissionsCount: PERMISSIONS.length,
    rolesCount: roles.length,
    usersCount: USERS.length,
  };
}

async function runSeed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    const result = await seedData();
    console.log(
      `Đã tạo ${result.permissionsCount} quyền, ${result.rolesCount} role, ${result.usersCount} người dùng.`
    );
  } catch (err) {
    console.error("Seed Error:", err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runSeed();
}

module.exports = { PERMISSIONS, ROLES, USERS, seedData };
