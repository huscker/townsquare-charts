import {
  configureVueProject,
  defineConfigWithVueTs,
  vueTsConfigs,
} from "@vue/eslint-config-typescript";
import prettier from "eslint-config-prettier/flat";
import pluginVue from "eslint-plugin-vue";
import { includeIgnoreFile } from "eslint/config";

configureVueProject({ rootDir: import.meta.dirname });

export default [
  ...includeIgnoreFile([
    `${import.meta.dirname}/.gitignore`,
    `${import.meta.dirname}/.prettierignore`,
  ]),
  ...defineConfigWithVueTs(
    pluginVue.configs["flat/recommended"],
    vueTsConfigs.recommendedTypeChecked,
    prettier,
    { rules: { "vue/multi-word-component-names": "off" } },
  ),
];
