/**
 * Adds the tomorrow-prep widget without committing prebuild output.
 * iOS: WidgetKit extension (systemSmall, accessoryRectangular, accessoryInline; iPad home uses systemSmall).
 * Android: home-screen AppWidget.
 * App Group id is group.${bundleId}.widget. The entitlement is a placeholder
 * until the department head registers it for the EAS build.
 */
const fs = require('fs');
const path = require('path');
const {
  withDangerousMod,
  withEntitlementsPlist,
  withInfoPlist,
  withXcodeProject,
  withAndroidManifest,
  AndroidConfig,
} = require('@expo/config-plugins');

const TARGET_NAME = 'TomorrowWidget';
const WIDGET_KIND = 'TomorrowWidget';
const SOURCE_ROOT = path.join('widgets', 'tomorrow');

function bundleIdOf(config) {
  return config.ios?.bundleIdentifier || 'com.dailyschedule.app';
}

function androidPackageOf(config) {
  return config.android?.package || 'com.iharu.app';
}

function appGroupId(config) {
  const bundleId = bundleIdOf(config);
  return `group.${bundleId}.widget`;
}

function copyFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

function writeText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function withSharedIdentity(config) {
  const group = appGroupId(config);
  config = withEntitlementsPlist(config, cfg => {
    const current = cfg.modResults['com.apple.security.application-groups'];
    const groups = Array.isArray(current) ? current : [];
    if (!groups.includes(group)) groups.push(group);
    cfg.modResults['com.apple.security.application-groups'] = groups;
    return cfg;
  });
  config = withInfoPlist(config, cfg => {
    cfg.modResults.TomorrowWidgetAppGroup = group;
    return cfg;
  });
  return config;
}

function withIosWidgetFiles(config) {
  return withDangerousMod(config, [
    'ios',
    cfg => {
      const iosRoot = cfg.modRequest.platformProjectRoot;
      const projectRoot = cfg.modRequest.projectRoot;
      const dest = path.join(iosRoot, TARGET_NAME);
      const src = path.join(projectRoot, SOURCE_ROOT, 'ios');
      fs.mkdirSync(dest, { recursive: true });
      for (const name of ['TomorrowWidget.swift', 'Info.plist', 'TomorrowWidget.entitlements']) {
        copyFile(path.join(src, name), path.join(dest, name));
      }
      copyFile(
        path.join(projectRoot, 'assets', 'fonts', 'BMJUA_ttf.ttf'),
        path.join(dest, 'BMJUA_ttf.ttf'),
      );
      const group = appGroupId(cfg);
      const plist = fs.readFileSync(path.join(dest, 'Info.plist'), 'utf8')
        .replace(/<string>group\.[^<]*\.widget<\/string>/, `<string>${group}</string>`);
      writeText(path.join(dest, 'Info.plist'), plist);
      const entitlements = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.application-groups</key>
  <array>
    <string>${group}</string>
  </array>
</dict>
</plist>
`;
      writeText(path.join(dest, 'TomorrowWidget.entitlements'), entitlements);
      return cfg;
    },
  ]);
}

function unquote(value) {
  if (typeof value !== 'string') return value;
  return value.replace(/^"|"$/g, '');
}

function findTargetUuid(project, name) {
  const section = project.pbxNativeTargetSection();
  for (const key of Object.keys(section)) {
    if (key.endsWith('_comment')) continue;
    const target = section[key];
    if (unquote(target.name) === name) return key;
  }
  return null;
}

function mainTargetUuid(project) {
  const first = project.getFirstTarget();
  return first && first.uuid;
}

function developmentTeam(project, targetUuid) {
  const objects = project.hash.project.objects;
  const target = objects.PBXNativeTarget[targetUuid];
  const list = objects.XCConfigurationList[target.buildConfigurationList];
  for (const item of list.buildConfigurations) {
    const settings = objects.XCBuildConfiguration[item.value].buildSettings;
    const team = unquote(settings.DEVELOPMENT_TEAM);
    if (team) return team;
  }
  return null;
}

function setWidgetBuildSettings(project, targetUuid, config) {
  const objects = project.hash.project.objects;
  const target = objects.PBXNativeTarget[targetUuid];
  const list = objects.XCConfigurationList[target.buildConfigurationList];
  const team = developmentTeam(project, mainTargetUuid(project));
  const settings = {
    INFOPLIST_FILE: `${TARGET_NAME}/Info.plist`,
    CODE_SIGN_ENTITLEMENTS: `${TARGET_NAME}/${TARGET_NAME}.entitlements`,
    PRODUCT_BUNDLE_IDENTIFIER: `${bundleIdOf(config)}.${TARGET_NAME}`,
    PRODUCT_NAME: `"${TARGET_NAME}"`,
    IPHONEOS_DEPLOYMENT_TARGET: '15.1',
    TARGETED_DEVICE_FAMILY: '"1,2"',
    SWIFT_VERSION: '5.0',
    MARKETING_VERSION: config.version || '1.2.0',
    CURRENT_PROJECT_VERSION: String(config.ios?.buildNumber || '1'),
    GENERATE_INFOPLIST_FILE: 'NO',
    APPLICATION_EXTENSION_API_ONLY: 'YES',
    CODE_SIGN_STYLE: 'Automatic',
    SKIP_INSTALL: 'YES',
    CLANG_ENABLE_MODULES: 'YES',
    LD_RUNPATH_SEARCH_PATHS: '"$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks"',
  };
  if (team) settings.DEVELOPMENT_TEAM = team;
  for (const item of list.buildConfigurations) {
    const configuration = objects.XCBuildConfiguration[item.value];
    configuration.buildSettings = { ...configuration.buildSettings, ...settings };
  }
}

function ensureBuildPhase(project, targetUuid, isa, comment) {
  const target = project.pbxNativeTargetSection()[targetUuid];
  const exists = (target.buildPhases || []).some(phase => phase.comment === comment);
  if (!exists) project.addBuildPhase([], isa, comment, targetUuid);
}

function addSource(project, filePath, targetUuid) {
  const mainGroup = project.getFirstProject().firstProject.mainGroup;
  project.addSourceFile(filePath, { target: targetUuid }, mainGroup);
}

function addResource(project, filePath, targetUuid) {
  const mainGroup = project.getFirstProject().firstProject.mainGroup;
  const file = project.addFile(filePath, mainGroup, { target: targetUuid });
  if (!file) return;
  file.target = targetUuid;
  file.uuid = project.generateUuid();
  file.group = 'Resources';
  const ref = project.pbxFileReferenceSection()[file.fileRef];
  if (ref && filePath.endsWith('.ttf')) ref.lastKnownFileType = '"file"';
  project.addToPbxBuildFileSection(file);
  project.addToPbxResourcesBuildPhase(file);
}

function ensureDependency(project, appUuid, widgetUuid) {
  const objects = project.hash.project.objects;
  if (!objects.PBXTargetDependency) objects.PBXTargetDependency = {};
  if (!objects.PBXContainerItemProxy) objects.PBXContainerItemProxy = {};
  const app = objects.PBXNativeTarget[appUuid];
  const already = (app.dependencies || []).some(item => {
    const dep = objects.PBXTargetDependency[item.value];
    return dep && dep.target === widgetUuid;
  });
  if (!already) project.addTargetDependency(appUuid, [widgetUuid]);
}

function withIosWidgetTarget(config) {
  return withXcodeProject(config, cfg => {
    const project = cfg.modResults;
    const appUuid = mainTargetUuid(project);
    let widgetUuid = findTargetUuid(project, TARGET_NAME);
    if (!widgetUuid) {
      const created = project.addTarget(
        TARGET_NAME,
        'app_extension',
        TARGET_NAME,
        `${bundleIdOf(cfg)}.${TARGET_NAME}`,
      );
      widgetUuid = created.uuid;
      ensureBuildPhase(project, widgetUuid, 'PBXSourcesBuildPhase', 'Sources');
      ensureBuildPhase(project, widgetUuid, 'PBXResourcesBuildPhase', 'Resources');
      ensureBuildPhase(project, widgetUuid, 'PBXFrameworksBuildPhase', 'Frameworks');
      addSource(project, `${TARGET_NAME}/TomorrowWidget.swift`, widgetUuid);
      addResource(project, `${TARGET_NAME}/BMJUA_ttf.ttf`, widgetUuid);
      project.addFramework('WidgetKit.framework', { target: widgetUuid });
      project.addFramework('SwiftUI.framework', { target: widgetUuid });
      if (appUuid) ensureDependency(project, appUuid, widgetUuid);
    }
    setWidgetBuildSettings(project, widgetUuid, cfg);
    stripUndefined(project);
    return cfg;
  });
}

function stripUndefined(project) {
  const objects = project.hash.project.objects;
  for (const section of Object.values(objects)) {
    if (!section || typeof section !== 'object') continue;
    for (const entry of Object.values(section)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      for (const key of Object.keys(entry)) {
        if (entry[key] === undefined) delete entry[key];
      }
    }
  }
}

function withAndroidWidgetFiles(config) {
  return withDangerousMod(config, [
    'android',
    cfg => {
      const androidRoot = cfg.modRequest.platformProjectRoot;
      const projectRoot = cfg.modRequest.projectRoot;
      const pkg = androidPackageOf(cfg);
      const javaDir = path.join(androidRoot, 'app', 'src', 'main', 'java', ...pkg.split('.'), 'widget');
      const srcRoot = path.join(projectRoot, SOURCE_ROOT, 'android');
      let kotlin = fs.readFileSync(path.join(srcRoot, 'TomorrowWidgetProvider.kt'), 'utf8');
      kotlin = kotlin.replace(/^package .+$/m, `package ${pkg}.widget`);
      kotlin = kotlin.replace(/import com\.iharu\.app\.R/, `import ${pkg}.R`);
      writeText(path.join(javaDir, 'TomorrowWidgetProvider.kt'), kotlin);
      const res = path.join(androidRoot, 'app', 'src', 'main', 'res');
      const copies = [
        ['res/layout/tomorrow_widget.xml', 'layout/tomorrow_widget.xml'],
        ['res/xml/tomorrow_widget_info.xml', 'xml/tomorrow_widget_info.xml'],
        ['res/drawable/tomorrow_widget_bg.xml', 'drawable/tomorrow_widget_bg.xml'],
        ['res/drawable/haru_sun.xml', 'drawable/haru_sun.xml'],
        ['res/values/tomorrow_widget_colors.xml', 'values/tomorrow_widget_colors.xml'],
        ['res/values-night/tomorrow_widget_colors.xml', 'values-night/tomorrow_widget_colors.xml'],
        ['res/values/tomorrow_widget_strings.xml', 'values/tomorrow_widget_strings.xml'],
      ];
      for (const [from, to] of copies) {
        copyFile(path.join(srcRoot, from), path.join(res, to));
      }
      copyFile(
        path.join(projectRoot, 'assets', 'fonts', 'BMJUA_ttf.ttf'),
        path.join(res, 'font', 'bmjua.ttf'),
      );
      return cfg;
    },
  ]);
}

function ensureScheme(application, scheme) {
  const activities = application.activity || [];
  const main = AndroidConfig.Manifest.getMainActivityOrThrow({ manifest: { application: [application] } });
  const filters = main['intent-filter'] || [];
  const has = filters.some(filter => {
    const data = filter.data || [];
    return data.some(item => item.$?.['android:scheme'] === scheme);
  });
  if (!has) {
    filters.push({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [{ $: { 'android:scheme': scheme } }],
    });
    main['intent-filter'] = filters;
  }
  return activities;
}

function withAndroidWidgetManifest(config) {
  return withAndroidManifest(config, cfg => {
    const manifest = cfg.modResults;
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    const receivers = application.receiver || [];
    const name = '.widget.TomorrowWidgetProvider';
    if (!receivers.some(receiver => receiver.$?.['android:name'] === name)) {
      receivers.push({
        $: {
          'android:name': name,
          'android:exported': 'false',
          'android:label': '@string/tomorrow_widget_label',
        },
        'intent-filter': [
          { action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] },
          { action: [{ $: { 'android:name': 'app.iharu.widget.TOMORROW_UPDATE' } }] },
          { action: [{ $: { 'android:name': 'app.iharu.widget.TOMORROW_MIDNIGHT' } }] },
        ],
        'meta-data': [{
          $: {
            'android:name': 'android.appwidget.provider',
            'android:resource': '@xml/tomorrow_widget_info',
          },
        }],
      });
      application.receiver = receivers;
    }
    const scheme = cfg.scheme || 'iharu';
    ensureScheme(application, scheme);
    return cfg;
  });
}

function withTomorrowWidget(config) {
  config = withSharedIdentity(config);
  config = withIosWidgetFiles(config);
  config = withIosWidgetTarget(config);
  config = withAndroidWidgetFiles(config);
  config = withAndroidWidgetManifest(config);
  return config;
}

module.exports = withTomorrowWidget;
