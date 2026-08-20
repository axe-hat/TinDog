export interface UserRow {
  id: number;
  email: string;
  password: string;
  created_at: string;
}

export interface DogRow {
  id: number;
  user_id: number | null;
  name: string;
  breed: string;
  age: number;
  gender: string;
  city: string;
  bio: string;
  photo: string;
  is_demo: number;
  created_at: string;
}

export type PublicDog = Omit<DogRow, "user_id" | "is_demo">;

export interface AuthedRequestUser {
  id: number;
  email: string;
}
