import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import ClientPage from "./ClientPage";
import Companion from "./companion/Companion";
import "./style.css";

const cid = new URLSearchParams(location.search).get("c");
createRoot(document.getElementById("root")!).render(<StrictMode>{cid ? <ClientPage id={cid} /> : <><App /><Companion /></>}</StrictMode>);
