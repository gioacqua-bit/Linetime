// Linetime — end-to-end tests of the interface with a mocked native layer.
// Copyright (C) 2026 The Linetime authors
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Run in Chromium and in WebKit, the engine of the macOS system webview.

import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE = fileURLToPath(new URL("../fixtures/project", import.meta.url));
const MOCK = readFileSync(fileURLToPath(new URL("./mock-tauri.js", import.meta.url)), "utf8");
const ROOT = "/Users/test/Test collection";

function seed() {
  const files = {}, dirs = ["/Users", "/Users/test", ROOT];
  const walk = d => {
    for (const name of readdirSync(d)) {
      const p = join(d, name), rel = relative(FIXTURE, p).split("\\").join("/");
      if (statSync(p).isDirectory()) { dirs.push(`${ROOT}/${rel}`); walk(p); }
      else files[`${ROOT}/${rel}`] = readFileSync(p, "utf8");
    }
  };
  walk(FIXTURE);
  return { files, dirs, roots: [], picks: [ROOT] };
}

const mock = page => page.evaluate(() => window.__linetimeMock.state());
const file = async (page, rel) => (await mock(page)).files[`${ROOT}/${rel}`];

async function openProject(page) {
  await page.getByRole("button", { name: "Open project folder" }).click();
  await expect(page.locator("#ptitle")).toHaveText("Test collection");
  await expect(page.locator("#inner .node")).toHaveCount(3);
}
/* Places the cursor without keyboard shortcuts, which differ on macOS. */
const caretAt = (ta, at) => ta.evaluate((el, at) => { const n = at === "end" ? el.value.length : at; el.focus(); el.setSelectionRange(n, n); }, at);
async function openPiece(page, id) {
  await page.locator(`#inner .node[data-id="${id}"] .hitbox`).click();
  await page.locator(".popup [data-pa=open]").click();
  await expect(page.locator("body")).toHaveClass(/side-open/);
}

test.describe("desktop build", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(`window.__LINETIME_MOCK_SEED__ = ${JSON.stringify(seed())};`);
    await page.addInitScript(MOCK);
    await page.goto("/");
  });

  test("opens a project folder and shows its timeline", async ({ page }) => {
    await expect(page.locator("html")).toHaveClass(/desktop/);
    await openProject(page);
    await expect(page.locator("#inner .ntitle")).toHaveText(["Alpha", "Beta", "Gamma"]);
    await expect(page.locator("#storeNote")).toContainText("Test collection");
    await expect(page.locator(".legend")).toContainText("Interlude");
  });

  test("saves edits to the piece's file", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "alpha.md");
    await page.locator("#f-text").press("End");
    await page.locator("#f-text").pressSequentially(" Added words here.");
    await expect(page.locator("#dirty")).toHaveText("Unsaved changes");
    await expect(page.locator("#wc .delta")).toHaveText("+3");
    await page.locator("#b-save").click();
    await expect(page.locator("#dirty")).toHaveText("Saved");
    expect(await file(page, "pieces/alpha.md")).toContain("Added words here.");
    expect(await file(page, "pieces/alpha.md")).toMatch(/^---\ntitle: "Alpha"/);
  });

  test("warns about unsaved changes before opening the story bible, which lives in the main folder", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "beta.md");
    await page.locator("#f-text").fill("Changed.");
    await page.locator("#b-bible").click();
    await expect(page.locator(".modal p")).toContainText("Your changes to “Beta” aren’t saved yet");
    await page.getByRole("dialog").getByRole("button", { name: "Save first" }).click();
    await expect(page.locator("body")).toHaveClass(/bible/);
    expect(await file(page, "pieces/beta.md")).toContain("Changed.");
    await page.locator("#f-text").press("End");
    await page.locator("#f-text").pressSequentially("\n\nNew rule.");
    await page.keyboard.press(process.platform === "darwin" ? "Meta+s" : "Control+s");
    await expect(page.locator("#dirty")).toHaveText("Saved");
    expect(await file(page, "story-bible.md")).toContain("New rule.");
    expect(await file(page, "pieces/story-bible.md")).toBeUndefined();
    await page.locator("#m-prev").click();
    await expect(page.locator("#preview table th")).toHaveText(["Name", "Chapter"]);
  });

  test("adds a piece between two pieces, moves it and deletes it", async ({ page }) => {
    await openProject(page);
    await page.locator("#b-add").click();
    await page.locator('.gap[data-at="1"]').click();
    await page.locator("#f-title").fill("Inserted");
    await page.locator("#b-save").click();
    await page.locator("#b-close").click();
    await expect(page.locator("#inner .ntitle")).toHaveText(["Alpha", "Inserted", "Beta", "Gamma"]);
    expect(JSON.parse(await file(page, "linetime.json")).order).toEqual(["alpha.md", "inserted.md", "beta.md", "gamma.md"]);

    await page.locator('#inner .node[data-id="inserted.md"] .hitbox').click();
    await page.locator(".popup [data-pa=right]").click();
    await expect(page.locator("#inner .ntitle")).toHaveText(["Alpha", "Beta", "Inserted", "Gamma"]);

    await page.locator(".popup [data-pa=del]").click();
    await expect(page.locator(".modal p")).toContainText("pieces/inserted.md will be deleted");
    await page.getByRole("dialog").getByRole("button", { name: "Delete piece" }).click();
    await expect(page.locator("#inner .ntitle")).toHaveText(["Alpha", "Beta", "Gamma"]);
    expect(await file(page, "pieces/inserted.md")).toBeUndefined();
  });

  test("reorders pieces by dragging", async ({ page }) => {
    await openProject(page);
    const from = await page.locator('#inner .node[data-id="gamma.md"] .hitbox').boundingBox();
    const to = await page.locator('#inner .node[data-id="alpha.md"] .hitbox').boundingBox();
    const y = from.y + from.height - 24;
    await page.mouse.move(from.x + from.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 - 40, y, { steps: 4 });
    await page.mouse.move(to.x + 10, y, { steps: 12 });
    await page.mouse.up();
    await expect(page.locator("#inner .ntitle")).toHaveText(["Gamma", "Alpha", "Beta"]);
    expect(JSON.parse(await file(page, "linetime.json")).order).toEqual(["gamma.md", "alpha.md", "beta.md"]);
  });

  test("sends LaTeX and project exports to the native save dialog", async ({ page }) => {
    await openProject(page);
    await page.locator("#b-export").click();
    await page.locator('input[name=fmt][value=latex]').check();
    await page.locator("[data-x=go]").click();
    await expect(page.locator("#toast")).toContainText("Exported to test-collection-latex.zip");
    await page.locator("#b-export").click();
    await page.locator('input[name=fmt][value=project]').check();
    await page.locator("[data-x=go]").click();
    await expect.poll(async () => (await mock(page)).saved.length).toBe(2);
    const [latex, project] = (await mock(page)).saved;
    const zip = Buffer.from(latex.data, "base64");
    expect(zip.subarray(0, 2).toString()).toBe("PK");
    expect(zip.toString("latin1")).toContain("test-collection/main.tex");
    expect(zip.toString("latin1")).toContain("chapters/01-alpha.tex");
    const pz = Buffer.from(project.data, "base64").toString("utf8");
    expect(pz).toContain("test-collection/story-bible.md");
    expect(pz).toContain("test-collection/pieces/gamma.md");
  });

  test("asks before quitting with unsaved changes", async ({ page }) => {
    await openProject(page);
    await page.evaluate(() => window.__linetimeCloseRequested(1));
    await expect.poll(async () => (await mock(page)).closed).toBe(1);

    await openPiece(page, "gamma.md");
    await page.locator("#f-text").fill("Unsaved.");
    await page.evaluate(() => { window.__linetimeCloseRequested(2); });
    await expect(page.locator(".modal p")).toContainText("Quit Linetime?");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    expect((await mock(page)).closed).toBe(1);
    expect((await mock(page)).acks).toEqual([1, 2]);

    await page.evaluate(() => { window.__linetimeCloseRequested(3); });
    await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).click();
    await expect.poll(async () => (await mock(page)).closed).toBe(2);
    expect(await file(page, "pieces/gamma.md")).not.toContain("Unsaved.");
  });

  test("opens links in the system browser", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "gamma.md");
    await page.locator("#m-prev").click();
    await page.locator("#preview a").click();
    await expect.poll(async () => (await mock(page)).opened).toEqual(["https://example.org/source"]);
    expect(page.url()).toMatch(/127\.0\.0\.1/);
  });

  test("remembers the theme and reopens the last project", async ({ page }) => {
    await openProject(page);
    await page.locator("#b-theme").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", /light|dark/);
    const theme = await page.locator("html").getAttribute("data-theme");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("#ptitle")).toHaveText("Test collection");
    await expect(page.locator("#inner .node")).toHaveCount(3);
  });

  test("creates a new project folder inside the chosen location", async ({ page }) => {
    await page.evaluate(() => window.__linetimeMock.setNextPick("/Users/test"));
    await page.locator("[data-act=newproj]").click();
    await expect(page.locator('.modal input[value=browser]')).toBeHidden();
    await page.locator("#np-title").fill("Novel");
    await page.locator("[data-x=go]").click();
    await expect(page.locator("#ptitle")).toHaveText("Novel");
    const st = await mock(page);
    expect(st.dirs).toContain("/Users/test/Novel/pieces");
    expect(JSON.parse(st.files["/Users/test/Novel/linetime.json"]).title).toBe("Novel");
  });

  test("shows the whole-work preview with word counts", async ({ page }) => {
    await openProject(page);
    await page.locator("#b-book").click();
    await expect(page.locator(".bk-art h1")).toHaveText(["Alpha", "Beta", "Gamma"]);
    await expect(page.locator(".bk-total")).toContainText("words in 3 pieces");
    await expect(page.locator(".bk-art").nth(1).locator("strong")).toHaveText("glass");
  });

  test("splits a thread, moves a piece between threads, joins them, and undoes it all", async ({ page }) => {
    await openProject(page);
    await page.locator('#inner .node[data-id="alpha.md"] .hitbox').click();
    await page.locator(".popup [data-split]").click();
    await page.locator("#sp-title").fill("Harbour");
    await page.locator(".modal").locator('input[value="beta.md"]').check();
    await page.locator(".modal").getByRole("button", { name: "Split thread" }).click();
    await expect(page.locator(".ltitle .lt")).toHaveText(["Test collection", "Harbour"]);
    let meta = JSON.parse(await file(page, "linetime.json"));
    expect(meta.version).toBe(2);
    const harbour = meta.threads[1];
    expect(harbour).toMatchObject({ title: "Harbour", from: "alpha.md" });
    expect(meta.placement).toEqual({ "beta.md": harbour.id });
    expect(meta.order).toEqual(["alpha.md", "beta.md", "gamma.md"]);

    // the threads' nodes do not share a line, and the reading order is kept across threads
    const y = async id => (await page.locator(`#inner .node[data-id="${id}"]`).boundingBox()).y;
    expect(await y("beta.md")).toBeGreaterThan(await y("alpha.md") + 100);

    // drag Gamma onto the Harbour thread
    const g = await page.locator('#inner .node[data-id="gamma.md"] .hitbox').boundingBox();
    const b = await page.locator('#inner .node[data-id="beta.md"] .hitbox').boundingBox();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height - 24);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + g.height + 20, { steps: 4 });
    await page.mouse.move(g.x + g.width / 2, b.y + b.height - 24, { steps: 10 });
    await page.mouse.up();
    await expect.poll(async () => JSON.parse(await file(page, "linetime.json")).placement["gamma.md"]).toBe(harbour.id);
    await expect(page.locator(".ltitle .lm").nth(1)).toContainText("2 pieces");

    // undo the move, then the split
    await page.locator("[data-ta=undo]").click();
    await expect(page.locator("#toast")).toContainText("Undone: Move “Gamma” to “Harbour”");
    expect(JSON.parse(await file(page, "linetime.json")).placement["gamma.md"]).toBeUndefined();
    await page.keyboard.press("Control+z");
    await expect(page.locator(".ltitle")).toHaveCount(0);
    expect(JSON.parse(await file(page, "linetime.json")).threads).toHaveLength(1);
    await page.keyboard.press("Control+Shift+z");
    await expect(page.locator(".ltitle .lt")).toHaveText(["Test collection", "Harbour"]);

    // Gamma joins... the other way round: Harbour joins the main thread at Gamma
    await page.locator('#inner .node[data-id="gamma.md"] .hitbox').click();
    await page.locator(".popup [data-join]").click();
    await page.locator(".modal").getByRole("button", { name: "Join threads" }).click();
    expect(JSON.parse(await file(page, "linetime.json")).threads[1].into).toBe("gamma.md");
    await expect(page.locator("#lanes path.lane-x")).toHaveCount(2);

    // remove the thread: its piece goes back to the main thread, and undo brings the thread back
    await page.locator('.ltitle [data-lmenu]').nth(1).click();
    await page.locator('.lmenu [data-la=remove]').click();
    await page.locator(".modal").getByRole("button", { name: "Remove thread" }).click();
    await expect(page.locator(".ltitle")).toHaveCount(0);
    expect(JSON.parse(await file(page, "linetime.json")).placement).toEqual({});
    await page.keyboard.press("Control+z");
    await expect(page.locator(".ltitle .lt")).toHaveText(["Test collection", "Harbour"]);
    expect(JSON.parse(await file(page, "linetime.json")).placement["beta.md"]).toBe(harbour.id);
  });

  test("brings a deleted piece back with undo, and deletes it again with redo", async ({ page }) => {
    await openProject(page);
    await page.locator('#inner .node[data-id="beta.md"] .hitbox').click();
    await page.locator(".popup [data-pa=del]").click();
    await page.locator(".modal").getByRole("button", { name: "Delete piece" }).click();
    await expect(page.locator("#inner .node")).toHaveCount(2);
    expect(await file(page, "pieces/beta.md")).toBeUndefined();
    await page.locator("[data-ta=undo]").click();
    await expect(page.locator("#inner .ntitle")).toHaveText(["Alpha", "Beta", "Gamma"]);
    expect(await file(page, "pieces/beta.md")).toContain("**glass**");
    expect(JSON.parse(await file(page, "linetime.json")).order).toEqual(["alpha.md", "beta.md", "gamma.md"]);
    await page.locator("[data-ta=redo]").click();
    await expect(page.locator("#inner .node")).toHaveCount(2);
    expect(await file(page, "pieces/beta.md")).toBeUndefined();
  });

  test("lays the timeline out in story time from each piece's date", async ({ page }) => {
    await openProject(page);
    for (const [id, when] of [["alpha.md", "Spring 1924"], ["gamma.md", "14 March 1891"]]) {
      await page.locator(`#inner .node[data-id="${id}"] .hitbox`).click();
      await page.locator(`.popup [data-when="${id}"]`).fill(when);
      await page.locator(`.popup [data-when="${id}"]`).press("Enter");
      await expect(page.locator(`#inner .node[data-id="${id}"] .nwhen`)).toHaveText(when);
    }
    expect(await file(page, "pieces/gamma.md")).toContain('when: "14 March 1891"');
    await page.locator("[data-ax=story]").click();
    await page.locator("[data-ta=arrange]").click();
    const order = () => page.evaluate(() => [...document.querySelectorAll("#inner .node")].sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left)).map(n => n.dataset.id));
    await expect.poll(order).toEqual(["gamma.md", "beta.md", "alpha.md"]);
    await expect(page.locator('#inner .node[data-id="gamma.md"] .nread')).toHaveText("read 3rd");
    const meta = JSON.parse(await file(page, "linetime.json"));
    expect(meta.storyOrder).toEqual(["gamma.md", "beta.md", "alpha.md"]);
    expect(meta.order).toEqual(["alpha.md", "beta.md", "gamma.md"]);
    // the Preview can follow story time too
    await page.locator("#b-book").click();
    await page.locator("#bk-axis").selectOption("story");
    await expect(page.locator(".bk-art h1")).toHaveText(["Gamma", "Beta", "Alpha"]);
    await page.locator('.tab[data-view="timeline"]').click();
    await page.keyboard.press("Control+z");
    await expect.poll(order).toEqual(["alpha.md", "beta.md", "gamma.md"]);
  });

  test("reads character, world and idea files, and highlights a character's pieces", async ({ page }) => {
    await openProject(page);
    await page.locator('.tab[data-view="characters"]').click();
    await expect(page.locator(".fhead .fn").first()).toHaveText("Main cast");
    await expect(page.locator(".dhead h2")).toHaveText("The keeper");
    await expect(page.locator('.esheet th').filter({ hasText: "Favourite tool" })).toHaveCount(1);
    await expect(page.locator(".esheet .chip.on")).toHaveText(["Alpha", "Gamma"]);
    await page.locator("[data-a=onTL]").click();
    await expect(page.locator('.tab[data-view="timeline"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#inner .node.hl")).toHaveCount(2);
    await expect(page.locator('#inner .node[data-id="beta.md"]')).toHaveClass(/nohl/);
    await page.locator("#hl-sel").selectOption("");
    await expect(page.locator("#inner .node.hl")).toHaveCount(0);

    await page.locator('.tab[data-view="world"]').click();
    await expect(page.locator("#v-world .dhead h2")).toHaveText("The lighthouse");
    await expect(page.locator("#v-world .esheet .chip.on")).toHaveText(["The keeper", "Alpha"]);

    await page.locator('.tab[data-view="brainstorm"]').click();
    await expect(page.locator(".idea .s")).toHaveText(["Low tide shows the wreck", "The light as a promise"]);
    await expect(page.locator("#edges line.edge")).toHaveCount(1);
  });

  test("writes characters as Markdown, renames their files and keeps references", async ({ page }) => {
    await openProject(page);
    await page.locator('.tab[data-view="characters"]').click();
    await page.getByRole("button", { name: "+ New character" }).click();
    await page.keyboard.type("Ada Varga");
    await page.keyboard.press("Enter");
    await expect.poll(() => file(page, "characters/ada-varga.md")).toContain('name: "Ada Varga"');
    expect(await file(page, "characters/new-character.md")).toBeUndefined();
    await page.locator(".esheet .cell").first().click();
    await page.keyboard.type("Treasurer");
    await page.locator('.esheet .chip[data-id="beta.md"]').click();
    await page.locator("[data-a=field]").click();
    await page.keyboard.type("Boat");
    await page.keyboard.press("Enter");
    await expect.poll(() => file(page, "characters/ada-varga.md")).toMatch(/pieces: \["beta\.md"\][\s\S]*## Role\n\nTreasurer\n[\s\S]*## Boat\n/);

    // renaming a piece renames its file; references in characters, ideas and linetime.json follow
    await page.locator('.tab[data-view="timeline"]').click();
    await openPiece(page, "alpha.md");
    await page.locator("#f-title").fill("First light");
    await page.locator("#b-save").click();
    await expect(page.locator("#dirty")).toHaveText("Saved");
    expect(await file(page, "pieces/first-light.md")).toContain('title: "First light"');
    expect(await file(page, "characters/the-keeper.md")).toContain('pieces: ["first-light.md","gamma.md"]');
    expect(await file(page, "world/the-lighthouse.md")).toContain('pieces: ["first-light.md"]');
    expect(await file(page, "brainstorm/the-light-as-a-promise.md")).toContain('pieces: ["first-light.md"]');
  });

  test("adds an idea with a picture and a link on the brainstorm board", async ({ page }) => {
    await openProject(page);
    await page.locator('.tab[data-view="brainstorm"]').click();
    await page.locator("[data-b=add]").click();
    await page.locator("#i-sum").fill("Fog as memory");
    await page.locator("#i-body").fill("Three days *without* a horizon.");
    await page.locator('#i-pieces [data-ip="gamma.md"]').click();
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await page.locator("[data-addpic]").setInputFiles({ name: "fog.png", mimeType: "image/png", buffer: png });
    await expect(page.locator("#i-pics img")).toHaveAttribute("src", /^data:image\/png;base64,/);
    await page.locator(".modal").getByRole("button", { name: "Done" }).click();
    await expect.poll(() => file(page, "brainstorm/fog-as-memory.md")).toContain("Three days *without* a horizon.");
    const st = await mock(page);
    expect(st.bin[`${ROOT}/brainstorm/images/new-idea-1.png`]).toBe(png.toString("base64"));
    expect(await file(page, "brainstorm/fog-as-memory.md")).toContain('pictures: ["images/new-idea-1.png"]');

    await page.locator("[data-b=link]").click();
    await page.locator(".idea", { hasText: "Fog as memory" }).click();
    await page.locator(".idea", { hasText: "Low tide" }).click();
    await expect(page.locator("#edges line.edge")).toHaveCount(2);
    expect(await file(page, "brainstorm/fog-as-memory.md")).toContain('links: ["low-tide-shows-the-wreck.md"]');
  });

  test("previews and exports one thread, with each piece labelled by its thread", async ({ page }) => {
    await openProject(page);
    await page.locator('#inner .node[data-id="beta.md"] .hitbox').click();
    await page.locator(".popup [data-split]").click();
    await page.locator("#sp-title").fill("Harbour");
    await page.locator(".modal").locator('input[value="gamma.md"]').check();
    await page.locator(".modal").getByRole("button", { name: "Split thread" }).click();
    await page.locator("#b-book").click();
    await expect(page.locator(".toc-i .th")).toHaveText(["Test collection", "Test collection", "Harbour"]);
    await page.locator("#bk-thread").selectOption({ label: "Harbour" });
    await expect(page.locator(".bk-art h1")).toHaveText(["Gamma"]);
    await page.locator("#bk-export").click();
    await expect(page.locator(".modal").locator('input[name=scope][value=thread]')).toBeChecked();
    await page.locator('input[name=fmt][value=md]').check();
    await page.locator("[data-x=go]").click();
    await expect.poll(async () => (await mock(page)).saved.length).toBe(1);
    const md = Buffer.from((await mock(page)).saved[0].data, "base64").toString("utf8");
    expect((await mock(page)).saved[0].name).toBe("test-collection-harbour.md");
    expect(md).toContain("# Test collection: Harbour\n\n## Gamma\n\n*Harbour*\n");
    expect(md).not.toContain("Alpha");

    await page.locator("#b-export").click();
    await page.locator('input[name=fmt][value=project]').check();
    await page.locator("[data-x=go]").click();
    await expect.poll(async () => (await mock(page)).saved.length).toBe(2);
    const pz = Buffer.from((await mock(page)).saved[1].data, "base64").toString("utf8");
    expect(pz).toContain("test-collection/characters/the-keeper.md");
    expect(pz).toContain("test-collection/brainstorm/low-tide-shows-the-wreck.md");
  });

  test("highlights the paragraph being written, and shows a placeholder in an empty piece", async ({ page }) => {
    await openProject(page);
    await page.locator("#b-add").click();
    await page.locator('#inner .gap[data-at="3"]').click();
    const ta = page.locator("#f-text");
    await expect(ta).toHaveAttribute("placeholder", "Click to write. Markdown-friendly.");
    expect(await ta.evaluate(el => el.matches(":placeholder-shown"))).toBe(true);
    await ta.click();
    await page.keyboard.type("First paragraph.\n\nSecond paragraph, which is the one being written.");
    expect(await ta.evaluate(el => el.matches(":placeholder-shown"))).toBe(false);
    const band = page.locator("#bd-band"), line = i => page.locator("#bd-inner .bl").nth(i);
    await expect(band).toBeVisible();
    const near = async i => Math.abs((await band.boundingBox()).y + 3 - (await line(i).boundingBox()).y) < 2;
    expect(await near(2)).toBe(true);
    await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp");
    await expect.poll(() => near(0)).toBe(true);
    await page.keyboard.press("ControlOrMeta+a");   // Cmd+A on macOS
    await expect(band).toBeHidden();
    await page.keyboard.press("ArrowDown");
    await expect(band).toBeVisible();
    await page.locator("#m-prev").click();
    await expect(page.locator("#backdrop")).toBeHidden();
    await page.locator("#m-edit").click();
    // the option in the project settings turns it off
    await page.locator("#brand").click();
    await page.getByRole("menuitem", { name: "Project settings…" }).click();
    await page.locator("#ps-hl").uncheck();
    await page.locator(".modal [data-x=go]").click();
    await ta.click();
    await expect(band).toBeHidden();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("linetime-writing")).highlight)).toBe(false);
  });

  test("keeps the line being written at the same height in focus mode", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "alpha.md");
    const ta = page.locator("#f-text");
    await ta.fill(Array.from({ length: 60 }, (_, i) => `Paragraph ${i + 1} of a long piece, long enough to wrap onto a second line in the sidebar.`).join("\n\n"));
    await page.locator("#b-focus").click();
    await ta.click();
    await caretAt(ta, "end");
    await page.keyboard.type(" More.");
    const y0 = (await page.locator("#bd-band").boundingBox()).y;
    const h = (await ta.boundingBox()).height;
    expect(y0).toBeGreaterThan(h * 0.25); expect(y0).toBeLessThan(h * 0.6);
    await caretAt(ta, 0);
    await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
    await page.keyboard.type("Typed here. ");
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.type("And here.");
    await expect.poll(async () => Math.abs((await page.locator("#bd-band").boundingBox()).y - y0)).toBeLessThan(40);
  });

  test("marks unknown words and forms to avoid, and corrects them from the menu", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "alpha.md");
    const ta = page.locator("#f-text");
    await ta.click(); await caretAt(ta, "end");
    await page.keyboard.type("\n\nThe keepr saw the gray sea near Vell harbour with Ilves.\n\nAn `inlinecodez` span and https://example.org/zzqq stay unmarked.");
    await expect(page.locator("#bd-inner .sp-bad")).toHaveText(["keepr", "Ilves"]);
    await expect(page.locator("#bd-inner .sp-voc")).toHaveText(["gray", "Vell harbour"]);
    const clickOn = async loc => { const r = await loc.boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
    await clickOn(page.locator("#bd-inner .sp-voc", { hasText: "gray" }));
    await page.locator("#spmenu").getByRole("menuitem", { name: "Use “grey”" }).click();
    await expect(ta).toHaveValue(/saw the grey sea/);
    await expect(page.locator("#bd-inner .sp-voc")).toHaveText(["Vell harbour"]);
    await clickOn(page.locator("#bd-inner .sp-bad", { hasText: "keepr" }));
    await expect(page.locator("#spmenu .sugs")).toContainText("keeper");
    await page.locator("#spmenu").getByRole("menuitem", { name: "keeper" }).first().click();
    await expect(ta).toHaveValue(/The keeper saw/);
    await expect(page.locator("#bd-inner .sp-bad")).toHaveText(["Ilves"]);   // the underlines have moved to the corrected text
    await clickOn(page.locator("#bd-inner .sp-bad", { hasText: "Ilves" }));
    await page.locator("#spmenu").getByRole("menuitem", { name: "Add to the project dictionary" }).click();
    await expect(page.locator("#bd-inner .sp-bad")).toHaveCount(0);
    expect(await file(page, "dictionary.txt")).toBe("Ilves\n");
    // undo in the editor brings back the word that was corrected
    await page.locator("#b-undo").click();
    await expect(ta).toHaveValue(/The keepr saw/);
  });

  test("ignores a word in one piece, and checks Italian when the project is in Italian", async ({ page }) => {
    await openProject(page);
    await page.locator("#brand").click();
    await page.getByRole("menuitem", { name: "Project settings…" }).click();
    await page.locator("#ps-lang").selectOption("it");
    await page.locator(".modal [data-x=go]").click();
    expect(JSON.parse(await file(page, "linetime.json")).spellLang).toBe("it");
    await openPiece(page, "beta.md");
    const ta = page.locator("#f-text");
    await ta.fill("Il guardiano dell’isola vide la caza e il faro, perché era l'alba. Zorblax.");
    await ta.press("End");
    await expect(page.locator("#bd-inner .sp-bad")).toHaveText(["caza", "Zorblax"]);
    const r = await page.locator("#bd-inner .sp-bad", { hasText: "Zorblax" }).boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await expect(page.locator("#spmenu")).toContainText("Not in the Italiano dictionary");
    await page.locator("#spmenu").getByRole("menuitem", { name: "Ignore in this piece" }).click();
    await expect(page.locator("#bd-inner .sp-bad")).toHaveText(["caza"]);
    expect(JSON.parse(await file(page, "linetime.json")).spellIgnore).toEqual({ "beta.md": ["Zorblax"] });
  });

  test("lists the words to look at in the whole project", async ({ page }) => {
    await openProject(page);
    await openPiece(page, "gamma.md");
    await page.locator("#f-text").fill("The last chaptr, in gray light.");
    await page.locator("#b-save").click();
    await expect(page.locator("#dirty")).toHaveText("Saved");
    await page.locator("#b-close").click();
    await page.locator("#brand").click();
    await page.getByRole("menuitem", { name: "Check spelling…" }).click();
    const dlg = page.locator(".modal");
    await expect(dlg.locator(".sprow")).toHaveCount(1);
    await expect(dlg.locator(".spt")).toHaveText("Gamma");
    await expect(dlg.locator(".chip")).toHaveText(["gray", "chaptr"]);
    await dlg.locator(".chip", { hasText: "chaptr" }).click();
    await expect(page.locator("body")).toHaveClass(/side-open/);
    expect(await page.locator("#f-text").evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd))).toBe("chaptr");
  });
});

test.describe("browser build", () => {
  test("loads without the desktop layer and without errors", async ({ page }) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/desktop/);
    await expect(page.locator(".empty")).toContainText(/project/i);
    expect(errors).toEqual([]);
  });
});
