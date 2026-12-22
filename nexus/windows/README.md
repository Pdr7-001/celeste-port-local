# NEXUS Windows Direct — experimental

Independent local-file launcher for Unity Windows installations. Folder/ZIP/RAR -> validated PE -> virtual guest disk -> Wine process with the game executable as its first argument. No remote PC, account, CMD or network proxy. Game files are never sent to the server. The imported installation is stored in IndexedDB for future visits; removal is available in the player. Guest mutations and saves are still volatile.

## Runtime assembly (maintainer only)

Pinned upstream: [HeyPuter/wine-demo site-2026-11-23](https://github.com/HeyPuter/wine-demo/releases/tag/site-2026-11-23), 918108160 bytes, SHA-256 checked by prepare-runtime.py. The upstream [gex](https://github.com/HeyPuter/gex) runtime is AGPL-3.0-only; Wine and other components have their own licenses. Retain credits, notices and corresponding source obligations before redistribution. Do not commit the upstream application bundle or game files.

Download the release tar from the above release and run the maintainer script with the tar and the new output directory nexus/windows/runtime. The tool verifies the release, extracts regular files, checks the loader anchors and inserts local guest files before boot. Serve the resulting directory with COOP/COEP headers or the scoped service worker. No shell interaction is required from players.

## Verification

The integration tests verify package resolution and process arguments; they are not gameplay tests. MiSide's tested Unity IL2CPP demo crashed in the upstream gex demo during engine initialization, even with reduced job-worker count. The release package could not be downloaded in this restricted local environment. The actual runtime integration and gameplay remain unverified. Do not merge the branch into production until a real game session is verified.

The local import test read the known MiSide demo ZIP: 1,770 files, 624,467,441 bytes, AMD64. 77 unit/archive tests passed. The pinned upstream runtime assembly also passed on GitHub Actions. The actual PE smoke test passed in Chromium. Direct3D feature level 11.0 failed device creation under software WebGPU; the lower-level test selected 10.1 and presented 12 frames successfully. The demo is not playable yet.

The real publisher demo downloaded successfully and reached engine initialization but ran out of guest address space at the 2 GiB arena ceiling. The integration now explicitly requests the runtime's documented memory64 option from the first process, rather than relying on automatic detection. This requires Chromium memory64 support and is under verification.

The first memory64 demo run did not produce a game window: the engine log reported a crash after exhausting the separate 4–8 GiB Wine data arena. The workflow's previous frame count incorrectly counted the single blank compositor frame repeatedly. The new check requires a real window with advancing frame count. GEX_W64_TOP is now set experimentally to a 16 GiB virtual address limit, based on the runtime's own diagnostic. This is virtual address space, not a claim that 16 GiB physical RAM is allocated.

The 16 GiB setting failed before Wine startup because the Chromium engine refused growth beyond 16 GiB; the setting left no room for the runtime above that address. The current experiment uses a 12 GiB arena top, leaving headroom below that measured limit.

The 12 GiB configuration reached the real MiSide window and produced 234 compositor frames before the arena was exhausted again. Direct3D 10.1 also reported unsupported post-processing shaders. The next test sets 15 GiB (below observed Chromium limit) and does not claim the game is playable.

The 15 GiB experiment passed the strict 90-second demo render test: the MiSide window produced 2,534 compositor frames and was still running before intentional shutdown. Unity initialized graphics and input. Some post-processing shaders remain unsupported. Menu navigation, actual gameplay, audio and sustained performance have not yet been validated; this is not a production-ready release.
