# Bl3nd

Bl3nd is a browser-based 3D workspace hosted as a static GitHub Pages site. It uses native HTML, CSS and JavaScript modules with Three.js delivered through a pinned CDN import map. There is no application build step, package install or backend service.

This README covers repository setup, publishing and updates. Ongoing release history, architecture decisions, known issues and the engineering roadmap belong in [HANDOFF.md](HANDOFF.md).

## Requirements

- A GitHub repository with a `main` branch.
- GitHub Actions enabled for the repository.
- GitHub Pages available for the repository.
- A modern browser with WebGPU or WebGL2 support. An internet connection is needed on first load to retrieve the Three.js modules from the CDN.

## One-time GitHub configuration

1. Confirm the application files are at the repository root: `index.html`, `manifest.json`, `version.json`, `sw.js`, `src/` and `assets/`.
2. Confirm these workflow files exist at their exact paths:
   - `.github/workflows/unpack-update.yml`
   - `.github/workflows/pages.yml`
3. Open **Settings → Actions → General → Workflow permissions** and choose **Read and write permissions**. The update-unpack workflow needs permission to commit extracted files and remove uploaded ZIPs.
4. Open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
5. Make sure Actions are not disabled for the repository. The Pages workflow builds a static artifact directly from the repository; it does not run a bundler or install dependencies.

## Publish and open the app

Commit the application files to `main`. The Pages workflow assembles and deploys the static site. Once the deployment succeeds, open:

`https://<owner>.github.io/<repository>/`

Replace `<owner>` and `<repository>` with the GitHub account and repository names. The repository's **Actions** tab shows the build and deployment status, and the Pages deployment job reports the published URL.

To install the app on a phone, open the published URL in the browser and use its **Install app** or **Add to Home Screen** command when available. No separate installer is required.

## Upload an application update

Bl3nd uses small ZIP patches so updates can be applied without replacing the whole repository.

1. Keep each ZIP's entries relative to the repository root. For example: `src/main.js`, `src/core/example.js`, `index.html`.
2. Do not wrap the files in an extra project folder. Do not include `.git/`, `uploads/` or `.github/workflows/` in a patch.
3. In the GitHub repository, open `uploads/` and choose **Add file → Upload files**.
4. Upload the ZIP itself. Do not extract it on GitHub and do not upload the individual files.
5. Commit the upload to `main`.
6. Open **Actions** and confirm **Unpack uploaded update packages** succeeds. It safely extracts the ZIP into the repository root, removes the uploaded archive and commits the changes. A successful unpack run triggers the Pages deployment workflow.
7. After the Pages deployment succeeds, refresh or reopen the published app.

The unpack workflow rejects absolute paths and parent-directory traversal, and excludes workflow files from extraction. Permanent workflow changes must be made directly in GitHub's file editor, not through an application patch ZIP.

## Run the automated tests

The project does not need npm dependencies for its test suite. With Node.js installed, run this from the repository root:

```sh
node --test tests/*.test.js
```

The tests use Node's built-in test runner. The browser application itself still runs as static files; the test command is only for development checks.

## Troubleshooting

**The update workflow does not start.** Check that the ZIP is directly inside `uploads/`, has a `.zip` extension and was committed to `main`.

**The unpack workflow fails.** Open its run log in **Actions**. Check that the archive is a valid ZIP, contains repository-relative paths and does not include files outside the allowed project tree. Correct the archive and upload a replacement.

**Pages does not publish.** Confirm **Settings → Pages** uses **GitHub Actions**, then check the Pages workflow run. After an uploaded patch, the Pages workflow runs only after the unpack workflow completes successfully.

**The browser still shows an older app after deployment.** Close other open Bl3nd tabs or installed-app windows, then reopen the published URL and refresh. The app uses a service worker, so an already-open tab can continue using the previously loaded application until it refreshes.

## Project notes

- Application source: `src/`
- Static entry point: `index.html`
- PWA manifest and icons: `manifest.json`, `assets/`
- Service worker and deployed-version marker: `sw.js`, `version.json`
- Automated and manual regression checks: `tests/`
- Living engineering handoff, roadmap and changelog: `HANDOFF.md`
