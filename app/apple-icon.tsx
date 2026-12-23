import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#F5A524",
          color: "#12303A",
          fontSize: 124,
          fontWeight: 800,
        }}
      >
        C
      </div>
    ),
    { ...size },
  );
}
