import "next-auth";

declare module "next-auth" {
  interface User {
    id: string;
    username: string;
    email: string;
    fullName: string;
    role: string;
    roleId: string;
    isActive: boolean;
    permissions: Array<{
      resource: string;
      action: string;
    }>;
  }

  interface Session {
    user: {
      id: string;
      username: string;
      email: string;
      fullName: string;
      role: string;
      roleId: string;
      isActive: boolean;
      permissions: Array<{
        resource: string;
        action: string;
      }>;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    username: string;
    fullName: string;
    role: string;
    roleId: string;
    isActive: boolean;
    lastRefreshed?: number;
    permissions: Array<{
      resource: string;
      action: string;
    }>;
  }
}
