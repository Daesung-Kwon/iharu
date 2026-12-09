const appJson = require('./app.json');

/**
 * app.json stays the static config. This file only adds the tomorrow widget
 * plugin. The App Group id is derived in the plugin from ios.bundleIdentifier.
 */
module.exports = ({ config }) => {
  const base = config && config.slug ? config : appJson.expo;
  const plugins = [...(base.plugins || [])];
  const already = plugins.some(plugin => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return name === './plugins/withTomorrowWidget';
  });
  if (!already) plugins.push('./plugins/withTomorrowWidget');
  return { ...base, plugins };
};
