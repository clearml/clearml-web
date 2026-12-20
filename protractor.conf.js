// Protractor configuration file, see link for more information
// https://github.com/angular/protractor/blob/master/lib/config.ts

const { SpecReporter }          = require('jasmine-spec-reporter');
// const { Jasmine2HtmlReporter }  = require('protractor-jasmine2-html-reporter');
// const { jasmineReporters }      = require('jasmine-reporters');


exports.config = {
  params: {
    login: {
      email: 'default',
      password: 'default'
    }
  },

  allScriptsTimeout: 11000,
  specs: [
    './e2e/**/*.e2e-spec.ts'
  ],
  capabilities: {
    'browserName': 'chrome',
    chromeOptions: {
      args: ["--headless", "--disable-gpu",  "--no-sandbox", "--window-size=1280x1024"]
      // binary: "/usr/bin/chromedriver"
    }

  },
  directConnect: true,
  baseUrl: 'http://localhost:4200/', // https://app.staging.allegro.ai/models
  framework: 'jasmine',
  jasmineNodeOpts: {
    showColors: true,
    defaultTimeoutInterval: 30000,
    print: function() {}
  },
  onPrepare() {
    browser.driver.manage().window().maximize();
    browser.get("/");
    // guy@seematics.com
    // guy.seematics@gmail.com
    browser.manage().addCookie({"name": "", "value": ""});


    require('ts-node').register({
      project: 'e2e/tsconfig.e2e.json'
    });

    var Jasmine2HtmlReporter = require('protractor-jasmine2-html-reporter');
    var jasmineReporters = require('jasmine-reporters')
    jasmine.getEnv().addReporter(new SpecReporter({ spec: { displayStacktrace: true } }));
    jasmine.getEnv().addReporter(new Jasmine2HtmlReporter({
        savePath: 'build/reports', // ./reports/
        screenshotsFolder: 'images',
        takeScreenshotsOnlyOnFailures: true,
        // showPassed: false
    }));

    jasmine.getEnv().addReporter(new jasmineReporters.JUnitXmlReporter({
        consolidateAll: true,
        savePath: 'build/reports'
    }));

    var AllureReporter = require('jasmine-allure-reporter');
    jasmine.getEnv().addReporter(new AllureReporter({
      resultsDir: 'build/allure-results'
    }));
    jasmine.getEnv().afterEach(function(done){
      browser.takeScreenshot().then(function (png) {
        allure.createAttachment('Screenshot', function () {
          return new Buffer(png, 'base64')
        }, 'image/png')();
        done();
      })
    });
  }
};
