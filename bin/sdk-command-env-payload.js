"use strict";
/* Generated from public SDK 1.8.0 dist bytes; no SDK source vendoring. */
module.exports = {
  "schemaVersion": 1,
  "patchId": "brabbler-sdk-command-env-1.8.0-v2",
  "packageName": "@earendil-works/pi-coding-agent",
  "packageVersion": "1.8.0",
  "packageJsonSha256": "c6cea1d1b7290cd596285ca4037deccb9c9a1e68ed801daa80ba6faea12874e8",
  "scope": "Twelve pinned modular SDK targets, including clipboard/browser helpers and RpcClient launch; excludes interactive-UI-only direct spawns, CLI/RPC bundles and arbitrary extension Node.js.",
  "helper": {
    "path": "dist/utils/brabbler-command-env.js",
    "content": "/** Brabbler child-command environment policy, pinned to SDK 1.8.0.\n * Install-time downstream patch; never imported from the application runtime.\n * This is hygiene, not an extension sandbox. Filter only the final child copy:\n * explicit empty environments stay empty, and SSH/account/session values survive.\n */\nexport function sdkCommandEnvironment(source = process.env, platform = process.platform) {\n    const environment = { ...source };\n    for (const key of Object.keys(environment)) {\n        const name = platform === \"win32\" ? key.toUpperCase() : key;\n        if (name === \"BRABBLER_PASSWORD\" || name === \"BRABBLER_SSH_RUNTIME\") delete environment[key];\n    }\n    return environment;\n}\n",
    "sha256": "4e4676eef2651dc3339089144b8447694d3da7bbbaabc7194120756f74de5137"
  },
  "files": [
    {
      "path": "dist/utils/child-process.js",
      "originalSha256": "cfc7b3361e42b61ee75aecc2b436ff7462f7e4431b4b646da7166f3c5706c9b8",
      "patchedSha256": "6bb28a69acbdc206463335a8f705c2777baa27a70605c276624ae80ebfe7b143",
      "replacements": [
        {
          "before": "import crossSpawn from \"cross-spawn\";\n",
          "after": "import crossSpawn from \"cross-spawn\";\nimport { sdkCommandEnvironment } from \"./brabbler-command-env.js\";\n"
        },
        {
          "before": "export function spawnProcess(command, args, options) {\n",
          "after": "export function spawnProcess(command, args, options) {\n    options = { ...options, env: sdkCommandEnvironment(options?.env ?? process.env) };\n"
        },
        {
          "before": "export function spawnProcessSync(command, args, options) {\n",
          "after": "export function spawnProcessSync(command, args, options) {\n    options = { ...options, env: sdkCommandEnvironment(options?.env ?? process.env) };\n"
        }
      ]
    },
    {
      "path": "dist/core/exec.js",
      "originalSha256": "7301c1656cc47bcadc9211c757cec2268940d9f250e51e50935795835469646b",
      "patchedSha256": "c5155e437160339e801adbf3c1d0aa2739413f9b2730686607d5b1b3fc8728d4",
      "replacements": [
        {
          "before": "import { spawn } from \"node:child_process\";\n",
          "after": "import { spawn } from \"node:child_process\";\nimport { sdkCommandEnvironment } from \"../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "        shell: false,\n",
          "after": "        shell: false,\n        env: sdkCommandEnvironment(),\n"
        }
      ]
    },
    {
      "path": "dist/core/resolve-config-value.js",
      "originalSha256": "8c4b3f7d9305d7bdd54e1e036f93f8e6520b991b8e7b68bd9bf759c90b058886",
      "patchedSha256": "20603a3750180f12b705bbbec479132e5810b640a93378c4471c89638b69b90a",
      "replacements": [
        {
          "before": "import { execSync, spawnSync } from \"child_process\";\n",
          "after": "import { execSync, spawnSync } from \"child_process\";\nimport { sdkCommandEnvironment } from \"../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "            env: transport === \"env\" ? { ...process.env, [SHELL_COMMAND_ENV_VAR]: command } : undefined,\n",
          "after": "            env: sdkCommandEnvironment(transport === \"env\" ? { ...process.env, [SHELL_COMMAND_ENV_VAR]: command } : process.env),\n"
        },
        {
          "before": "        const output = execSync(command, {\n",
          "after": "        const output = execSync(command, {\n            env: sdkCommandEnvironment(),\n"
        }
      ]
    },
    {
      "path": "dist/core/tools/bash.js",
      "originalSha256": "5ab52ebac7060b2cd239de12830f1dd882a55771846f2e397b424458762645e1",
      "patchedSha256": "e471d78388f75e64c83eca37c4d4348ad201099eef190877dc9819573ab4f4d0",
      "replacements": [
        {
          "before": "import { spawn } from \"child_process\";\n",
          "after": "import { spawn } from \"child_process\";\nimport { sdkCommandEnvironment } from \"../../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "                env: transport === \"env\" ? { ...shellEnv, [SHELL_COMMAND_ENV_VAR]: command } : shellEnv,\n",
          "after": "                env: sdkCommandEnvironment(transport === \"env\" ? { ...shellEnv, [SHELL_COMMAND_ENV_VAR]: command } : shellEnv),\n"
        }
      ]
    },
    {
      "path": "dist/core/tools/grep.js",
      "originalSha256": "99187a58f9aeae86c70889f7beeb0e8a516d831c87fe7068def84dc068ead922",
      "patchedSha256": "5411a6a7f92c264d423dee0379525fc5b7f6fa4bd30ea235c0d59a636b20e138",
      "replacements": [
        {
          "before": "import { spawn } from \"child_process\";\n",
          "after": "import { spawn } from \"child_process\";\nimport { sdkCommandEnvironment } from \"../../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "const child = spawn(rgPath, args, {\n",
          "after": "const child = spawn(rgPath, args, {\n                            env: sdkCommandEnvironment(),\n"
        }
      ]
    },
    {
      "path": "dist/core/tools/find.js",
      "originalSha256": "97dd507d15d0cb6b789ff1edfa792a672213015af3ebf56b9e7cc6fc39571190",
      "patchedSha256": "b235ffb6956a16969114c91545609f6bdc44d4943de3a740e920bf5403271b11",
      "replacements": [
        {
          "before": "import { spawn } from \"child_process\";\n",
          "after": "import { spawn } from \"child_process\";\nimport { sdkCommandEnvironment } from \"../../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "const child = spawn(fdPath, args, { stdio: [\"ignore\", \"pipe\", \"pipe\"] });",
          "after": "const child = spawn(fdPath, args, { env: sdkCommandEnvironment(), stdio: [\"ignore\", \"pipe\", \"pipe\"] });"
        }
      ]
    },
    {
      "path": "dist/core/footer-data-provider.js",
      "originalSha256": "77965f5510d48f0cf3be47f894a3902255e8f4e1c19c97b6801749472ccc8a68",
      "patchedSha256": "ee0671e84c8c32d7f5eeb42c4d8d4d1197404f8c480dd337e69b7cab8a0eca17",
      "replacements": [
        {
          "before": "import { execFile, spawnSync } from \"child_process\";\n",
          "after": "import { execFile, spawnSync } from \"child_process\";\nimport { sdkCommandEnvironment } from \"../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "        cwd: repoDir,\n        encoding: \"utf8\",",
          "after": "        cwd: repoDir,\n        env: sdkCommandEnvironment(),\n        encoding: \"utf8\","
        },
        {
          "before": "            cwd: repoDir,\n            encoding: \"utf8\",",
          "after": "            cwd: repoDir,\n            env: sdkCommandEnvironment(),\n            encoding: \"utf8\","
        }
      ]
    },
    {
      "path": "dist/utils/shell.js",
      "originalSha256": "f5f6faae864413571da1afdae91325b0307decc53d08c9cc6fa2e3941a28a660",
      "patchedSha256": "2036add068d1db70a104a0bfbb604cfa604b50d504f3a128a62bf4fd12aac1b5",
      "replacements": [
        {
          "before": "import { spawn, spawnSync } from \"child_process\";\n",
          "after": "import { spawn, spawnSync } from \"child_process\";\nimport { sdkCommandEnvironment } from \"./brabbler-command-env.js\";\n"
        },
        {
          "before": "            const result = spawnSync(\"where\", [executable], {\n",
          "after": "            const result = spawnSync(\"where\", [executable], {\n                env: sdkCommandEnvironment(),\n"
        },
        {
          "before": "spawnSync(\"which\", [executable], { encoding: \"utf-8\", timeout: 5000 })",
          "after": "spawnSync(\"which\", [executable], { env: sdkCommandEnvironment(), encoding: \"utf-8\", timeout: 5000 })"
        },
        {
          "before": "[\"/F\", \"/T\", \"/PID\", String(pid)], {\n",
          "after": "[\"/F\", \"/T\", \"/PID\", String(pid)], {\n                env: sdkCommandEnvironment(),\n"
        },
        {
          "before": "    const result = spawnSync(git, [\"var\", \"GIT_SHELL_PATH\"], { encoding:",
          "after": "    const result = spawnSync(git, [\"var\", \"GIT_SHELL_PATH\"], { env: sdkCommandEnvironment(), encoding:"
        },
        {
          "before": "        spawnSync(getTaskkillPath(), [\"/F\", \"/T\", ...pidArgs], {\n",
          "after": "        spawnSync(getTaskkillPath(), [\"/F\", \"/T\", ...pidArgs], {\n            env: sdkCommandEnvironment(),\n"
        }
      ]
    },
    {
      "path": "dist/utils/tools-manager.js",
      "originalSha256": "82530942dd291633d3c1afe0f09c2deff746582c8e2d665a75c6e11dd4e70eaf",
      "patchedSha256": "eeb90d93ca3e4a28e81924882a8577e2fe68da5f0ff1ad52bcece6ad4f1dc4f4",
      "replacements": [
        {
          "before": "import { spawnSync } from \"child_process\";\n",
          "after": "import { spawnSync } from \"child_process\";\nimport { sdkCommandEnvironment } from \"./brabbler-command-env.js\";\n"
        },
        {
          "before": "spawnSync(cmd, [\"--version\"], { stdio: \"pipe\" })",
          "after": "spawnSync(cmd, [\"--version\"], { env: sdkCommandEnvironment(), stdio: \"pipe\" })"
        },
        {
          "before": "spawnSync(command, args, { stdio: \"pipe\" })",
          "after": "spawnSync(command, args, { env: sdkCommandEnvironment(), stdio: \"pipe\" })"
        }
      ]
    },
    {
      "path": "dist/utils/clipboard-command.js",
      "originalSha256": "0217e7833c895a814f714b50b82482603168f27fe46424d67f6b57aecbf38114",
      "patchedSha256": "ba4b904568726f6db2441ec24fa693247e1939f3dce63917d1ea55bc1c977601",
      "replacements": [
        {
          "before": "import { spawn } from \"node:child_process\";\n",
          "after": "import { spawn } from \"node:child_process\";\nimport { sdkCommandEnvironment } from \"./brabbler-command-env.js\";\n"
        },
        {
          "before": "        const child = spawn(command, args, {\n",
          "after": "        const child = spawn(command, args, {\n            env: sdkCommandEnvironment(),\n"
        }
      ]
    },
    {
      "path": "dist/utils/open-browser.js",
      "originalSha256": "32ad205bc422b5fce56ddaaa2bbc4d853e613ef9bfee9fa2f53bb2d38ab41a62",
      "patchedSha256": "5acffa330be4533f319d3b9f296d07ac5e34962db8ec1d195b573246d411b381",
      "replacements": [
        {
          "before": "import { spawn } from \"node:child_process\";\n",
          "after": "import { spawn } from \"node:child_process\";\nimport { sdkCommandEnvironment } from \"./brabbler-command-env.js\";\n"
        },
        {
          "before": "spawn(cmd, args, { stdio: \"ignore\", detached: true, cwd: \"/\" })",
          "after": "spawn(cmd, args, { env: sdkCommandEnvironment(), stdio: \"ignore\", detached: true, cwd: \"/\" })"
        }
      ]
    },
    {
      "path": "dist/modes/rpc/rpc-client.js",
      "originalSha256": "6cbb7d183db13468af61af733013a97ee6f5547ccd44edb1f85647f8bd6f218c",
      "patchedSha256": "a852260d0c4357ac1ce2ccef05b542c9cb3a011e1bef24cb1cd3b2a8bf7f4668",
      "replacements": [
        {
          "before": "import { spawn } from \"node:child_process\";\n",
          "after": "import { spawn } from \"node:child_process\";\nimport { sdkCommandEnvironment } from \"../../utils/brabbler-command-env.js\";\n"
        },
        {
          "before": "            env: { ...process.env, ...this.options.env },\n",
          "after": "            env: sdkCommandEnvironment({ ...process.env, ...this.options.env }),\n"
        }
      ]
    }
  ]
};
