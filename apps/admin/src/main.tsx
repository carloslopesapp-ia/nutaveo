import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const sections = ["Utilizadores", "Receitas", "Exercícios", "Dicionário de alimentos", "Aditivos", "Perigos alimentares", "Dicas", "Pagamentos e créditos"];

function Admin() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 720, margin: "0 auto", padding: 16 }}>
      <h1 style={{ color: "#2e7d4f" }}>Nutaveo Admin</h1>
      <p>Backoffice do utilizador master. As secções ficam ativas a partir da Fase 1.</p>
      <ul>
        {sections.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Admin />
  </StrictMode>,
);
