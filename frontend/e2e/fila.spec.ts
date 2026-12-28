import { expect, type Page, test } from "@playwright/test";

const signUp = async (page: Page) => {
  const username = `loja${Date.now()}`;
  await page.goto("/register");
  await page.getByLabel("Usuário").fill(username);
  await page.getByLabel("E-mail").fill(`${username}@exemplo.com.br`);
  await page.getByLabel("Senha da conta").fill("senha123");
  await page.getByLabel("Repita a senha").fill("senha123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/dashboard\?balcao=1/);
};

const callNext = (page: Page) =>
  page.getByRole("button", { name: /^Chamar próxima/ });
/* A senha em atendimento, na placa do painel. */
const current = (page: Page) => page.locator(".placa");

test("dois balcões chamam juntos, a TV mostra os dois e o celular sabe a sua vez", async ({
  page: desk1,
  context,
  browser,
}) => {
  await signUp(desk1);
  await desk1.getByRole("button", { name: "Trocar balcão" }).click();
  await desk1.getByRole("button", { name: "Adicionar balcão" }).click();
  await desk1.getByRole("button", { name: /^Balcão 1/ }).click();
  await expect(desk1).toHaveURL(/balcao=1/);

  // A mesma conta em outras abas: balcão 2, a TV e a entrada.
  const desk2 = await context.newPage();
  await desk2.goto("/dashboard?balcao=2");
  const tvPath = await desk1
    .getByRole("link", { name: "Tela pública" })
    .getAttribute("href");
  const tv = await context.newPage();
  await tv.goto(tvPath!);
  await expect(tv.getByText("Ninguém na fila", { exact: true })).toBeVisible();

  const entry = await context.newPage();
  await entry.goto("/queue-entry");
  for (const code of ["A001", "A002", "A003"]) {
    await entry.getByRole("button", { name: "Gerar minha senha" }).click();
    await expect(entry.getByRole("status")).toContainText(code);
    if (code !== "A003") {
      await entry.getByRole("button", { name: "Retirar outra senha" }).click();
    }
  }

  // O celular de quem espera: outro navegador, sem conta, pelo endereço do QR code.
  const address = await entry
    .getByRole("link", { name: "Abrir neste aparelho", includeHidden: true })
    .getAttribute("href");
  const phone = await (
    await browser.newContext({ viewport: { width: 390, height: 844 } })
  ).newPage();
  await phone.goto(address!);
  await expect(phone.getByRole("status")).toContainText("3ª da fila");

  await expect(callNext(desk1)).toContainText("A001");
  await expect(callNext(desk2)).toContainText("A001");
  await Promise.all([callNext(desk1).click(), callNext(desk2).click()]);

  await expect(current(desk1)).toHaveText(/^A00[12]$/);
  await expect(current(desk2)).toHaveText(/^A00[12]$/);
  const [first, second] = [
    await current(desk1).innerText(),
    await current(desk2).innerText(),
  ];
  expect(first).not.toBe(second);
  await expect(tv.getByRole("status")).toContainText(
    `Senha ${first}, balcão 1.`,
  );
  await expect(tv.getByRole("status")).toContainText(
    `Senha ${second}, balcão 2.`,
  );
  await expect(phone.getByRole("status")).toContainText(
    "Você é a próxima pessoa",
  );

  await callNext(desk2).click();
  await expect(phone.getByRole("heading", { name: "Sua vez" })).toBeVisible();
  await expect(phone.getByRole("status")).toContainText("Balcão 2");
  await expect(phone).toHaveTitle("Sua vez: balcão 2");
});

test("a resposta da chamada se perde e ninguém é pulado", async ({ page }) => {
  await signUp(page);
  for (const code of ["A001", "A002"]) {
    await page.getByRole("button", { name: "Gerar senha" }).click();
    await expect(page.getByText(`${code} gerada.`)).toBeVisible();
  }

  // O servidor recebe e grava; a resposta é que não chega.
  let sent = 0;
  await page.route("**/call-next", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent++;
    if (sent > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });

  await callNext(page).click();
  await expect(current(page)).toHaveText("A001");
  await expect(callNext(page)).toContainText("A002");
  expect(sent).toBe(1);
  // Deu certo: nenhum aviso de erro.
  await expect(page.locator(".aviso")).toHaveCount(0);

  await expect(callNext(page)).toHaveAttribute("aria-disabled", "false");
  await callNext(page).click();
  await expect(current(page)).toHaveText("A002");
});
