import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    /** Solo en la sesión de libros.iarcania.com, que no trae `user`. */
    bookstoreUserId?: string;
    /** Solo en la sesión que alguien del panel abre en manillas.iarcania.com; tampoco trae `user`. */
    braceletUserId?: string;
    user: {
      id: string;
      role?: string;
    } & DefaultSession["user"];
  }

  interface User {
    role?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    role?: string;
  }
}
