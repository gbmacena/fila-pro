export interface IAuthService {
  register(
    username: string,
    email: string,
    password: string,
  ): Promise<{
    access_token: string;
    user: { id: string; username: string; email: string };
  }>;

  login(
    username: string,
    password: string,
  ): Promise<{
    access_token: string;
    user: { id: string; username: string; email: string };
  }>;
}
