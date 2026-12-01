// Prumo — lightweight zero-dep OpenCode plugin adapter (V1 + V2 compatible).
//
// Registers Prumo's canonical skills (`kit/skills/*/SKILL.md`) and slash
// commands (`kit/commands/*.md`) directly from the bundled kit using the
// shared `listKit` loader, plus injects core engineering discipline + zero-LLM
// codebase map into session context unless PRUMO_NO_ACTIVATE=1 / KIT_MCP_NO_ACTIVATE=1.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listKit, BUNDLED_KIT_ROOT } from '../../src/core/kit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const DISCIPLINE = [
  'Prumo engineering discipline: solve the complete task with the smallest safe diff; reuse existing codebase modules before adding files.',
  'Never cut trust-boundary validation, multi-tenant RLS defense-in-depth, or error handling that prevents data loss.',
  'Check resource `cost_tier` (`leve` / `medio` / `pesado`) before dispatching heavy subagent fan-out.',
].join(' ');

function buildPromptInjection() {
  if (process.env.PRUMO_NO_ACTIVATE === '1' || process.env.KIT_MCP_NO_ACTIVATE === '1') return '';
  if (process.env.PRUMO_NO_MAP === '1' || process.env.KIT_MCP_NO_MAP === '1') return DISCIPLINE;
  try {
    const { buildCodebaseMap } = require('../../kit/hooks/codebase-map.cjs');
    const map = buildCodebaseMap(process.cwd(), { timeoutMs: 2000 });
    return map ? `${DISCIPLINE}\n\n${map}` : DISCIPLINE;
  } catch {
    return DISCIPLINE;
  }
}

function withArguments(template, input) {
  const text = String(input ?? '');
  if (template.includes('$ARGUMENTS')) return template.replaceAll('$ARGUMENTS', text);
  return text.trim() ? `${template}\n\n${text.trim()}` : template;
}

export default {
  id: 'prumo',

  async setup(ctx) {
    const kit = await listKit(BUNDLED_KIT_ROOT);
    const skills = [...kit.skills, ...kit.skillsExtras];

    if (ctx?.skill?.transform) {
      await ctx.skill.transform((editor) => {
        for (const s of skills) {
          editor.add({
            id: s.name,
            name: s.name,
            description: s.description || '',
            path: s.absPath,
            content: s.skillContent ?? s.content ?? '',
          });
        }
      });
    }

    if (ctx?.command?.transform) {
      await ctx.command.transform((editor) => {
        for (const cmd of kit.commands) {
          editor.add({
            name: cmd.name,
            description: cmd.description || '',
            execute: async ({ sessionID, prompt, delivery }) => {
              await ctx.session.prompt({
                ...prompt,
                sessionID,
                text: withArguments(cmd.content ?? '', prompt?.text),
                delivery,
              });
            },
          });
        }
      });
    }

    if (ctx?.session?.hook) {
      const inject = (event) => {
        const text = buildPromptInjection();
        if (text && Array.isArray(event?.system)) event.system.push({ type: 'text', text });
      };
      await ctx.session.hook('context', inject);
      await ctx.session.hook('compaction', inject);
    }
  },

  async server() {
    const skillsDir = path.resolve(__dirname, '../../kit/skills');
    return {
      config: async (config) => {
        const kit = await listKit(BUNDLED_KIT_ROOT);
        config.command ??= {};
        for (const cmd of kit.commands) {
          config.command[cmd.name] = { description: cmd.description || '', template: cmd.content ?? '' };
        }
        config.skills ??= {};
        config.skills.paths ??= [];
        if (!config.skills.paths.includes(skillsDir)) config.skills.paths.push(skillsDir);
      },
      'experimental.chat.system.transform': async (_input, output) => {
        const text = buildPromptInjection();
        if (!text || !Array.isArray(output?.system)) return;
        if (output.system.length > 0 && typeof output.system[output.system.length - 1] === 'string') {
          output.system[output.system.length - 1] += `\n\n${text}`;
        } else {
          output.system.push(text);
        }
      },
    };
  },
};
