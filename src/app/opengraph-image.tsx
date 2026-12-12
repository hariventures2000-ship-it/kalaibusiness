import { ImageResponse } from "next/og";

export const alt = "Kalai Agency: travel, eco plates, and construction";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: 72, color: "#fff", background: "linear-gradient(120deg, #10152c 35%, #30245c 75%, #6d3be6)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 44, fontWeight: 700 }}>
          <svg width="96" height="96" viewBox="0 0 40 40">
            <path d="M6 4h8v32H6z" fill="#A78BFA" />
            <path d="M34 4H23.6L16 14.6V20l3.2 1.6z" fill="#38D9F8" />
            <path d="M16 22.4 25 36h10.2L21.4 16.6 16 21z" fill="#fff" />
          </svg>
          KALAI AGENCY
        </div>
        <div style={{ display: "flex", fontSize: 82, fontWeight: 800, lineHeight: 1.08, maxWidth: 980 }}>
          Three businesses. One vision. Infinite possibilities.
        </div>
        <div style={{ display: "flex", gap: 44, fontSize: 32 }}>
          <span style={{ color: "#38D9F8" }}>Travels</span>
          <span style={{ color: "#7BE8A4" }}>Eco Plates</span>
          <span style={{ color: "#FFB86B" }}>Construction</span>
        </div>
      </div>
    ),
    size,
  );
}
