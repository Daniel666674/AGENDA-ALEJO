import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./styles.css";
import PublicLayout from "./pages/PublicLayout";
import Home from "./pages/Home";
import Book from "./pages/Book";
import Appt from "./pages/Appt";
import AdminLayout from "./admin/AdminLayout";
import Agenda from "./admin/Agenda";
import CatalogAdmin from "./admin/CatalogAdmin";
import Clients from "./admin/Clients";
import QrPage from "./admin/QrPage";
import SettingsPage from "./admin/SettingsPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/reservar" element={<Book />} />
          <Route path="/cita/:code" element={<Appt />} />
        </Route>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="agenda" replace />} />
          <Route path="agenda" element={<Agenda />} />
          <Route path="catalogo" element={<CatalogAdmin />} />
          <Route path="clientas" element={<Clients />} />
          <Route path="qr" element={<QrPage />} />
          <Route path="ajustes" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
