import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Panelist — The judging platform for hackathons, conferences, and competitions";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(135deg, #171717 0%, #262626 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "12px",
              background: "#fafafa",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "36px",
              fontWeight: 700,
              color: "#171717",
            }}
          >
            P
          </div>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 700,
              color: "#fafafa",
              letterSpacing: "-0.02em",
            }}
          >
            Panelist
          </div>
        </div>
        <div
          style={{
            fontSize: "24px",
            color: "#a3a3a3",
            maxWidth: "600px",
            textAlign: "center",
            lineHeight: 1.4,
          }}
        >
          The judging platform for hackathons, conferences, and competitions
        </div>
      </div>
    ),
    { ...size }
  );
}
