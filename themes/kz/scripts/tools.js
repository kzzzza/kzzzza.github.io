/* global hexo */
'use strict';

const widgets = require('./lib/widgets');

// The registry is site content; the templates and widget bridge are reusable.
hexo.extend.helper.register('kz_tool', function(slug) {
  const tool = (this.theme.tools || []).find(item => item.slug === slug);
  if (!tool || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tool.slug)) {
    throw new Error('tools: unknown or invalid tool slug: ' + slug);
  }
  const widget = widgets.resolve(hexo, tool.widget);
  if (!widget) throw new Error('tools: missing HTML for ' + slug + ': ' + tool.widget);
  return Object.assign({}, tool, { widget_url: widgets.url(hexo, widget.id) });
});
