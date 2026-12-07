import { z } from "zod";

export const ImageInput = z.object({
  media_type: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  // ~3.5 MB of base64 per image keeps requests under hosting body limits
  data: z.string().min(100).max(3_500_000).regex(/^[A-Za-z0-9+/=]+$/, "Invalid base64"),
});
export type ImageInput = z.infer<typeof ImageInput>;
