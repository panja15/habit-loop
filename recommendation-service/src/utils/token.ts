import jwt, { type VerifyOptions } from "jsonwebtoken";
import { z } from "zod";
import { config } from "../config/index.js";

const tokenPayloadSchema = z.object({
  sub: z.string().uuid(),
  tenantId: z.string().uuid(),
  role: z.enum(["admin", "member"]),
  tokenType: z.string().optional(),
  iat: z.number().optional(),
  exp: z.number().optional(),
  iss: z.string().optional(),
  aud: z.union([z.string(), z.array(z.string())]).optional(),
});

export type VerifiedTokenPayload = z.infer<typeof tokenPayloadSchema>;

export const verifyToken = (
  token: string,
  secret: string = config.JWT_ACCESS_SECRET,
): Promise<VerifiedTokenPayload> => {
  return new Promise((resolve, reject) => {
    const options: VerifyOptions = {
      algorithms: ["HS256"],
    };

    if (config.JWT_ISSUER) {
      options.issuer = config.JWT_ISSUER;
    }
    if (config.JWT_AUDIENCE) {
      options.audience = config.JWT_AUDIENCE;
    }

    jwt.verify(token, secret, options, (err, decoded) => {
      if (err) {
        reject(err);
        return;
      }
      if (!decoded || typeof decoded === "string") {
        reject(new Error("Invalid token payload"));
        return;
      }
      const parsed = tokenPayloadSchema.safeParse(decoded);
      if (!parsed.success) {
        reject(new Error("Token missing required claims"));
        return;
      }
      if (parsed.data.tokenType === "refresh") {
        reject(new Error("Refresh token cannot be used as access token"));
        return;
      }
      resolve(parsed.data);
    });
  });
};
