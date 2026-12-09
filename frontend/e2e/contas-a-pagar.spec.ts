import { expect, test } from "@playwright/test";

// O caminho principal do app: criar a conta no banco, lançar um boleto e marcar como pago
test("lança uma conta a pagar e o saldo só muda quando ela é paga", async ({ page }) => {
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill("Teste ponta a ponta");
  await page.getByLabel("E-mail").fill(`e2e-${Date.now()}@imoney.dev`);
  await page.getByLabel("Senha", { exact: true }).fill("senha-do-teste-e2e");
  await page.getByRole("button", { name: "Criar conta" }).click();

  // Conta no banco com R$ 5.000,00
  await page.getByRole("link", { name: "Contas", exact: true }).click();
  await page.getByRole("button", { name: "Nova conta" }).click();
  let folha = page.getByRole("dialog");
  await folha.getByLabel("Nome").fill("Banco da empresa");
  await folha.getByLabel("Saldo inicial").fill("5.000,00");
  await folha.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Conta criada")).toBeVisible();

  // Boleto em aberto: ainda não mexe no saldo
  await page.getByRole("link", { name: "A pagar e receber" }).click();
  await page.getByRole("button", { name: "Nova conta a pagar" }).click();
  folha = page.getByRole("dialog");
  await folha.getByLabel("Valor").fill("1.200,00");
  await folha.getByLabel("Descrição").fill("Aluguel da sala");
  await folha.getByText("Moradia", { exact: true }).click();
  // Todo usuário novo já tem uma "Carteira": o boleto sai do banco
  await folha.getByLabel("Pago com").selectOption({ label: "Banco da empresa" });
  await folha.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Despesa adicionada")).toBeVisible();

  // Pagar: sai da lista de pendentes e o saldo cai
  // exact: sem ele, "Nova conta a pagar" também casa com "Pagar"
  await page.getByRole("button", { name: "Pagar", exact: true }).click();
  await expect(page.getByText("Aluguel da sala: paga")).toBeVisible();
  await expect(page.getByText(/Nada em aberto/)).toBeVisible();

  await page.getByRole("link", { name: "Contas", exact: true }).click();
  const banco = page.locator(".conta-cartao", { hasText: "Banco da empresa" });
  await expect(banco.locator(".valor-cartao")).toHaveText(/3\.800,00/);
});
