import path from 'node:path'
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite'
import vue from '@vitejs/plugin-vue'
import { mergePublicDirs, projectModePlugin, resolveProject } from './build-tools/projectMode.js'
import { pluginsModulePlugin, resolvePlugins } from './build-tools/pluginLoader.js'

// Without --mode <project>: the generic build, without plugins. With it: see build-tools/projectMode.js
// and, for the project's plugins, build-tools/pluginLoader.js.
export default defineConfig(({ command, mode }) => {
  const root = process.cwd()
  const buildEnv = loadEnv(mode, root, 'VIEWER_EDITOR_')
  const project = resolveProject({ command, mode, root, env: buildEnv })

  if (!project) {
    return {
      base: '/viewer-editor/',
      plugins: [vue(), pluginsModulePlugin([])],
    }
  }

  const mergeArgs = {
    genericDir: path.join(root, 'public'),
    projectDir: project.publicDir,
    targetDir: project.mergedPublicDir,
  }
  mergePublicDirs(mergeArgs)
  const { dir: pluginsDir, plugins } = resolvePlugins({ ids: project.plugins, root, env: buildEnv })

  return {
    base: project.base,
    envDir: project.dir,
    publicDir: project.mergedPublicDir,
    build: { outDir: project.outDir, emptyOutDir: true },
    // Plugins import 'vue' from the plugins repo: dedupe keeps one Vue instance.
    resolve: { dedupe: ['vue'] },
    // The dev server serves the plugin sources from outside this repo.
    server: plugins.length ? { fs: { allow: [searchForWorkspaceRoot(root), pluginsDir] } } : {},
    plugins: [vue(), projectModePlugin(project, mergeArgs), pluginsModulePlugin(plugins)],
  }
})
