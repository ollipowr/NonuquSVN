import { maskSecrets } from './maskSecrets';

export const outputDockProps = {
  keys: {
    collapsed: 'svn.outputCollapsed',
    height: 'svn.outputHeight',
    visible: 'svn.outputVisible',
  },
  boundsSelector: '.svn-panel, .svn-standalone-home-column',
  redact: maskSecrets,
};
