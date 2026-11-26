import jwt from "jsonwebtoken";

export interface TokenPayload {
  sub: string;
  tenantId?: string;
  role?: string;
  tokenType?: string;
  [key: string]: unknown;
}

export const verifyToken = (
  token: string,
  secret: string
): Promise<TokenPayload> => {
  return new Promise((resolve, reject) => {
    jwt.verify(token, secret, (err, decoded) => {
      if (err) {
        return reject(err);
      }
      resolve(decoded as TokenPayload);
    });
  });
};
