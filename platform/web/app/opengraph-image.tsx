import { ImageResponse } from "next/og";

export const alt = "FirmQuarry company intelligence";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: "100%", height: "100%", padding: 96, background: "#102e40", color: "white" }}>
      <div style={{ display: "flex", gap: 24, alignItems: "center", fontSize: 76, fontWeight: 700 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 104, height: 104, borderRadius: 24, background: "#0a777a", fontSize: 48 }}>FQ</div>
        FirmQuarry
      </div>
      <div style={{ display: "flex", marginTop: 32, fontSize: 40, color: "#bde4e1" }}>Source-backed company intelligence</div>
    </div>,
    size,
  );
}
