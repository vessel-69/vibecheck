import { Navigate, Route, Routes } from "react-router-dom";
import ReportPage from "./ReportPage";
import ScanPage from "./ScanPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<ScanPage />} />
      <Route path="/r/:token" element={<ReportPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
