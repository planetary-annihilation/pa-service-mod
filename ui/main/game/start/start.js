var SPLASH_DELAY_SECONDS = 2.0;

$(document).ready(function ()
{
    engine.call('game.debug.menuDocumentReady');

    // the check 'data_storage_model'
    if (localStorage['data_storage_model'] != '2.0') {

        /* a missing marker is not proof of a legacy store — it also happens when the
           marker alone is lost — so migrate known formats and never wipe wholesale */
        if (localStorage['data_storage_model'] == '1.0')
            cleanupLegacyStorage();

        localStorage['data_storage_model'] = '2.0';
    }
    if (localStorage['planet_storage_model'] != '1.0') {
        if (!localStorage['planets'])
            localStorage.setItem('planets', encode([]));
        localStorage.setItem('planet_storage_model', '1.0');
    }

    function OneTimePopup(name, filter) {
        var self = this;

        var showPopup = ko.observable(true).extend({ local: 'do_show_notice_' + name + '_popup' });

        self.display = ko.observable(false);
        self.dismiss = function () {
            self.display(false);
        }

        self.setup = function() {
            if (showPopup() && filter())
            {
                self.display(true);
                showPopup(false);
            }
        };
    };

    function AccountCreationPopup() {
        var self = this;

        var messageUserNameInUse = loc('!LOC:Username already in use.');
        var messageUserNameLengthInvalid = loc('!LOC:UserName must be between 3 and 20 characters.');
        var messageEmailInUse = loc('!LOC:Email already in use.');
        var messageEmailInvalid = loc('!LOC:Email is invalid');
        var messagePasswordsDoNotMatch = loc('!LOC:Passwords do not match.');
        var messagePasswordLengthInvalid = loc('!LOC:Password must be between 6 and 20 characters.');

        var messageInvalidCode = loc('!LOC:The entered code was invalid.');
        var messageTitleAlreadyActivated = loc('!LOC:This account already owns this title.');
        var messageCodeAlreadyUsed = loc('!LOC:The entered code has already been used.');
        var messageCodeConvertedToSteam = loc('!LOC:The entered code has already been converted to a steam key.');

        self.username = ko.observable();
        self.email = ko.observable();
        self.password = ko.observable();
        self.confirmPassword = ko.observable();
        self.key = ko.observable();

        self.usernameError = ko.observable('');
        self.emailError = ko.observable('');
        self.passwordError = ko.observable('');
        self.passwordConfirmError = ko.observable('');
        self.keyError = ko.observable('');
        self.unknownError = ko.observable('');

        self.playfabError = ko.observable('');

        self.waitingForResult = ko.observable(false);
        self.accountCreated = ko.observable(false);
        self.accountAuthorized = ko.observable(false);
        self.accountAlreadyExisted = ko.observable(false);

        self.authorizeExistingAccount = function (username) {
            self.username(username);
            self.accountCreated(true);
            self.accountAuthorized(false);
            self.accountAlreadyExisted(true);
        }

        self.successMessage = ko.observable('');

        self.inputIsValid = ko.computed(function () {

            if (self.accountCreated())
                return !!self.key();

            if (!self.username() || !self.email() || !self.password() || !self.confirmPassword() || !self.key())
                return false;

            if (self.username().length < 3 || self.username().length > 30) {
                self.usernameError(messageUserNameLengthInvalid);
                return false;
            }
            else
                self.usernameError('');

            if (self.password() !== self.confirmPassword()) {
                self.passwordConfirmError(messagePasswordsDoNotMatch);
                return false;
            }
            else
                self.passwordConfirmError('');

            if (self.password().length < 6 || self.password().length > 30) {
                self.passwordError(messagePasswordLengthInvalid);
                return false;
            }
            else
                self.passwordError('');

            return true;
        });

        self.processErrors = function (errors) {
            self.playfabError('');

            var email = errors.Email && errors.Email[0];
            var username = errors.UserName && errors.UserName[0];

            if (email) {
                if (email === 'Email is not vaild.')
                    self.playfabError(messageEmailInvalid);
                else if (email === "Email address already exists. ")
                    self.playfabError(messageEmailInUse);
                else
                    self.playfabError(email);
            }
            else if (username) {
                if (username === 'User name already exists.')
                    self.playfabError(messageUserNameInUse);
                else
                    self.playfabError(username);
            }
        };

        self.next = function () {
            if (self.waitingForResult())
                return;

            self.playfabError('');
            self.waitingForResult(true);

            if (self.accountCreated())
                self.redeemKey();
            else
                self.createAccount();
        }

        self.createAccount = function () {
            engine.asyncCall("ubernet.createUberNetAccount",
                     String(self.username()),
                     String(self.email()),
                     String(self.password()),
                     String(self.confirmPassword()))
            .done(function (data) {
                var result = parse(data);
                if (result.Errors) {
                    self.processErrors(result.Errors);
                    return;
                }

                self.accountCreated(true);
                self.redeemKey();
            })
            .fail(function (data) {
                console.error('createUberNetAccount fail');
                console.error(data);

                var result = parse(data);
                if (result.Errors) {
                    self.processErrors(result.Errors);
                    return;
                }
            })
            .always(function () {
                self.waitingForResult(false);
            });
        };

        self.redeemKey = function () {

            var activationSuccess = function () {
                self.accountAuthorized(true);
                self.successMessage(loc('!LOC:Your username is: __username__', { username: self.username() }));
                model.uberName(self.username());
                model.password(self.password());
                model.authenticateWithUberNetLogin();
            };

            var activationError = function (error) {
                switch (error) {
                    case 'InvalidActivationCode':
                        self.playfabError(messageInvalidCode);
                        break;
                    case 'TitleAlreadyActivatedForUser':
                        self.playfabError(messageTitleAlreadyActivated);
                        break;
                    case 'ActivationCodeAlreadyUsed':
                        self.playfabError(messageCodeAlreadyUsed);
                        break;
                    case 'ActivationCodeConvertedToSteamKey':
                        self.playfabError(messageCodeConvertedToSteam);
                        break;
                }
            }

            var call = engine.asyncCall("ubernet.activateTitle", String(self.key()));
            call.done(function (data) {
                data = parse(data);
                if (data === 'Success')
                    activationSuccess();
                else
                    activationError(data);
            });
            call.fail(function (data) {
                console.error('activateTitle : fail');
                console.error(data);
                data = parse(data);

                if (!data)
                    return;

                data = parse(data);
            });
        }
    }

    function LoginViewModel() {
        var self = this;

        self.showTutorialPopup = ko.observable(false);
        self.doShowTutorialPopup = ko.observable(true).extend({ local: 'do_show_tutorial_popup' });

        self.maybeShowTutorialPopup = function () {

            if (!api.content.usingTitans())
                return false;

            if (self.doShowTutorialPopup()) {
                self.showTutorialPopup(true);
                self.doShowTutorialPopup(false);
                self.showSinglePlayerMenu(false);
                self.showMultiplayerMenu(false);
                return true;
            }

            return false;
        }

        self.doShowTutorialContinuePopup = ko.observable(false);
        self.showTutorialContinuePopup = ko.observable(false);
        var showTutorialContinuePopupRule = ko.computed(function () {
            var recent = SaveGameUtility.mostRecentGame();
            if (recent && recent.name === "Tutorial")
                self.doShowTutorialContinuePopup(true);
        });

        self.startTutorialOrShowPopup = function () {
            self.doShowTutorialPopup(false);
            if (!self.doShowTutorialContinuePopup())
                TutorialUtility.startTutorial();
            else
                self.showTutorialContinuePopup(true);
        };

        self.showRedirectToNewAppid = ko.observable(false);
        self.oneTimePopups = {
            titans_gift:          new OneTimePopup('titans_gift',   function() { return api.content.titansWasKSGift() && (!api.steam.hasClient() || api.content.usingTitans()); }),
            titans_gift_on_steam: new OneTimePopup('titans_gift',   function() { return api.content.titansWasKSGift() && api.steam.hasClient() && !api.content.usingTitans(); }),
        };

        self.showCreateUbernetAccountPopup = ko.observable(false);
        self.accountCreationPopup = new AccountCreationPopup();
        self.openAccountCreationPopup = function () {
            self.showCreateUbernetAccountPopup(true);
        };
        self.closeAccountCreationPopup = function () {
            self.showCreateUbernetAccountPopup(false);
        };

        self.openTitleActivationPopup = function () {
            self.accountCreationPopup.authorizeExistingAccount(self.uberName());
            self.showCreateUbernetAccountPopup(true);
        };

        self.fullUpdate = ko.observable(false);
        self.fullUpdateText = ko.computed(function () {
            return loc(self.fullUpdate() ? '!LOC:Minimize' : '!LOC:View full column');
        });
        self.toggleFullUpdate = function () {
            self.fullUpdate(!self.fullUpdate());
        };

        self.hasCmdLineTicket = ko.observable(false);
        self.pageMessage = ko.observable();

        self.isSteamClientOnline = ko.observable().extend({ session: 'is_steam_client_online' });
        self.useSteam = ko.computed(function () {
            return api.steam.hasClient() && self.isSteamClientOnline();
        });
        self.notUsingSteam = ko.computed(function () {
            return !self.useSteam();
        });

        self.allowMicroTransactions = ko.observable().extend({ session: 'allow_micro_transactions' });
        self.microTransactionsAvailable = ko.observable().extend({ session: 'micro_transactions_available' });

        self.displayMode = ko.observable().extend({ session: 'display_mode' });

        self.readyToLogin = ko.observable(false);
        self.modeArray = ['startup', 'sign-in', 'ready']
        self.mode = ko.observable(0).extend({ session: 'start_mode' });

        self.hasSetupInfo = ko.observable().extend({ session: 'has_setup_info' });
        self.setupInfo = ko.observable().extend({ session: 'setup_info' });

        self.uiOptions = ko.observable({}).extend({ session: 'ui_options' });

        self.modeString = ko.computed(function () { return self.modeArray[self.mode()]; });
        self.showingSignIn = ko.computed(function () { return self.mode() === 1 && !self.useSteam() && !self.hasCmdLineTicket(); });
        self.showingReady = ko.computed(function () { return self.mode() === 2; });
        self.hasEverSignedIn = ko.observable(false).extend({ local: 'has_ever_signed_in' });
        self.showFirstTimeSignIn = ko.observable(false);
        self.startFirstSignIn = function () {
            self.showFirstTimeSignIn(true);
        };

        self.ajaxCallsInFlight = ko.observable(0);
        self.waitingForAjax = ko.computed(function () { return self.ajaxCallsInFlight() > 0; });

        self.usernameError = ko.observable('');
        self.emailError = ko.observable('');
        self.passwordError = ko.observable('');

        self.introVideoComplete = function() {
            engine.call('audio.pauseMusic', false);
        };

        self.inRegionSetup = ko.observable(false);

        self.lastSceneUrl = ko.observable().extend({ session: 'last_scene_url' });
        self.nextSceneUrl = ko.observable().extend({ session: 'next_scene_url' });

        self.passwordConfirm = ko.observable('');

        self.commanderImageLoadedClass = ko.observable();

        self.preferredCommander = ko.observable().extend({ local: 'preferredCommander_v2' });
        self.preferredCommanderImage = ko.observable(null);

        self.hasEverSelectedCommander = ko.observable().extend({ local: 'hasEverSelectedCommander_v2' });

        self.loadPreferredCommanderImage = function()
        {
            var image = null;

            if (self.preferredCommander())
                image = CommanderUtility.bySpec.getImage(self.preferredCommander());

            self.preferredCommanderImage(image);
        };

        self.commanderImgList = []; // deprecated

        self.commanderImages = ko.observableArray();

        self.loadCommanderImages = function()
        {
            var commanders = CommanderUtility.getKnownCommanders();

            if (self.signedInToUbernet())
            {
                commanders = _.filter(commanders, function(commanderSpec)
                {
                    var objectName = CommanderUtility.bySpec.getObjectName(commanderSpec);

                    var catalogItem = PlayFab.getCatalogItem(objectName);

                    return !catalogItem || ! catalogItem.NotForSale;
                });
            }
            var images = [];

            _.forEach(commanders, function(spec)
            {
                images.push(CommanderUtility.bySpec.getImage(spec));
            });

            self.commanderImages(_.shuffle(images));

            self.loadPreferredCommanderImage();
        }

        self.commanderImage = ko.computed(function()
        {
            var image = self.preferredCommanderImage();

            if (image)
                return image;

            if (!self.commanderImages().length)
                return null;

            return self.commanderImages()[0];
        });

        self.commanderImg = self.commanderImage;

        CommanderUtility.afterCommandersLoaded(function()
        {
            self.loadCommanderImages();
        });

        // reset previous game info
        self.lobbyId = ko.observable().extend({ session: 'lobbyId' });
        self.lobbyId(undefined);
        self.reconnectContent = ko.observable().extend({ session: 'game_content' });
        self.reconnectContent(undefined);
        self.gameTicket = ko.observable('').extend({ session: 'gameTicket' });
        self.gameTicket(undefined);
        self.gameHostname = ko.observable().extend({ session: 'gameHostname' });
        self.gameHostname(undefined);
        self.gamePort = ko.observable().extend({ session: 'gamePort' });
        self.gamePort(undefined);

        self.isLocalGame = ko.observable().extend({ session: 'is_local_game' });
        self.isLocalGame(undefined);
        self.serverType = ko.observable().extend({ session: 'game_server_type' });
        self.serverType(undefined);
        self.gameModIdentifiers = ko.observableArray().extend({ session: 'game_mod_identifiers' });
        self.gameModIdentifiers([]);
        self.serverSetup = ko.observable().extend({ session: 'game_server_setup' });
        self.serverSetup(undefined);
        self.gameType = ko.observable().extend({ session: 'game_type' });
        self.gameType(undefined);
        self.uuid = ko.observable('').extend({ session: 'invite_uuid' });
        self.uuid(undefined);
        self.privateGamePassword = ko.observable().extend({ session: 'private_game_password' });
        self.privateGamePassword('');

        self.password = ko.observable('');
        self.uberName = ko.observable('').extend({ local: 'uberName' });
        self.uberUserInfo = ko.observable({}).extend({ session: 'uberUserInfo' });
        self.userTitleData = ko.observable({}).extend({ session: 'uberTitleInfo' });
        var userTitleDataRule = ko.computed(function () {
            var user_info = self.uberUserInfo();

            if (user_info && user_info.UserTitleData)
                self.userTitleData(user_info.UserTitleData);
        });

        self.uberId = api.net.uberId;

        self.displayName = ko.observable('').extend({ session: 'displayName' });
        self.displayNameRule = ko.computed(function () {
            var userInfo = self.uberUserInfo();
            var bestName = self.uberName();

            if (!_.isEmpty(userInfo)) {
                if (userInfo.TitleDisplayName)
                    bestName = userInfo.TitleDisplayName;
                else if (self.userTitleData() && self.userTitleData().DisplayName)
                    bestName = self.userTitleData().DisplayName
                else if (userInfo.DisplayName)
                    bestName = userInfo.DisplayName;
                else if (userInfo.UberName)
                    bestName = userInfo.UberName;
            }

            self.displayName(bestName);
        });

        self.uberbarIdentifiers = ko.computed(function () {
            return {
                'uber_id': self.uberId(),
                'uber_name': self.uberName(),
                'display_name': self.displayName()
            }
        });
        self.uberbarIdentifiers.subscribe(function () {
            api.Panel.message('uberbar', 'uberbar_identifiers', self.uberbarIdentifiers());
        });

        self.jabberToken = ko.observable().extend({ session: 'jabberToken' });

        self.buildVersion = ko.observable().extend({ session: 'build_version' });
        self.buildVersionLocal = ko.observable().extend({ local: 'build_version' });

        self.ubernetBuildVersion = ko.observable().extend({ session: 'ubernet_build_version' });
        self.stableBuildVersion = ko.observable().extend({ session: 'stable_build_version' });

        self.buildNeedsUpdate = ko.pureComputed(function ()
        {
            if (DEV_MODE || ! self.stableBuildVersion() || ! self.buildVersion())
                return false;

            function getBranch(build)
            {
                var branchIndex = build.indexOf('-');
                if (branchIndex >= 0)
                    return build.substring(branchIndex);
                return '';
            }

            if (getBranch(self.buildVersion()) !== getBranch(self.stableBuildVersion()))
                return false;

            return self.buildVersion() < self.stableBuildVersion();
        });

        self.videoToPlayFullScreen = ko.observable('');

        self.videoToPlayAutoplay = ko.observable(false);
        self.videoAutoplayString = ko.computed(function () {
            return self.videoToPlayAutoplay() ? '1' : '0';
        });

        self.videoToPlayFullScreenIframeSource = ko.computed(function () {
            return 'http://www.youtube.com/embed/' + self.videoToPlayFullScreen() + '?modestbranding=1&amp;rel=0&amp;autoplay='
                    + self.videoAutoplayString() + '&amp;showinfo=0&amp;controls=0&amp;HD=1;vq=hd1080';
        });
        self.videoTitleFullScreen = ko.observable('Planetary Annihilation');
        self.videoLaunchExternal = function () {
            api.youtube.launchPage(self.videoToPlayFullScreen());
        }

        self.os = ko.observable('').extend({ session: 'os' });
        self.uberNetRegion = ko.observable().extend({ local: 'uber_net_region' });
        self.selectedUberNetRegion = ko.observable();
        self.uberNetRegions = ko.observableArray().extend({ session: 'uber_net_regions' });
        self.hasUberNetRegion = ko.computed(function () { return self.uberNetRegions().length ? true : false; });
        self.redirectToServer = ko.observable(false);
        self.redirectToReplay = ko.observable(false);
        self.redirectToCustomGame = ko.observable(false);
        self.redirectToGalacticWar = ko.observable(false);
        self.redirectToAISkirmish = ko.observable(false);
        self.redirectToMatchMaking = ko.observable(true);

        self.lastNewsSeen = ko.observable(0).extend({ local: 'lastNewsSeen' });

        self.useUbernetdev = ko.observable(false).extend({ session: 'use_ubernetdev' });

        self.localServerAvailable = ko.observable().extend({ session: 'local_server_available' });
        self.localServerRecommended = ko.observable().extend({ session: 'local_server_recommended' });
        self.localServerSetting = ko.observable().extend({ setting: { group: 'server', key: 'local' } });
        self.useLocalServer = ko.observable().extend({ session: 'use_local_server' });
        self.useLocalServerRule = ko.computed(function ()
        {
            if (!self.localServerAvailable())
                return false;
            var setting = self.localServerSetting();
            if (setting === 'OFF')
                return false;
            if (setting === 'ON')
                return true;
            return self.localServerRecommended();
        });
        self.useLocalServerRule.subscribe(self.useLocalServer);
        self.useLocalServer(self.useLocalServerRule());

        self.localServerMultiThreadSetting = ko.observable().extend({ setting: { group: 'server', key: 'multi_threading' } });
        self.useLocalServerMultiThreading = ko.observable().extend({ session: 'use_local_server_multi_threading' });
        self.useLocalServerMultiThreadingRule = ko.computed(function ()
        {
            var setting = self.localServerMultiThreadSetting();
            if (setting === 'OFF')
                return false;
            if (setting === 'ON')
                return true;
            return true;
        });
        self.useLocalServerMultiThreadingRule.subscribe(self.useLocalServerMultiThreading);
        self.useLocalServerMultiThreading(self.useLocalServerMultiThreadingRule());
        
        self.disableUPNPSetting = ko.observable().extend({ setting: { group: 'server', key: 'disable_upnp' } });
        self.disableUPNP = ko.observable().extend({ session: 'server_disable_upnp' });
        self.disableUPNPRule = ko.computed(function ()
        {
            var setting = self.disableUPNPSetting();
            if (setting === 'OFF')
                return false;
            if (setting === 'ON')
                return true;
            return false;
        });
        self.disableUPNPRule.subscribe(self.disableUPNP);
        self.disableUPNP(self.disableUPNPRule());

        self.aiSkirmish = ko.observable().extend({ session: 'ai_skirmish' });

        self.signedInToUbernet = ko.observable().extend({ session: 'signed_in_to_ubernet' });

        self.jabberAuthentication = ko.computed(function () {
            return {
                'uber_id': self.uberId(),
                'jabber_token': self.jabberToken(),
                'use_ubernetdev': self.useUbernetdev()
            };
        });
        self.resetJabber = (function () {
            var previous = {};

            return function (value) {
                if (!self.uberId() || !self.jabberToken() || JSON.stringify(value) === JSON.stringify(previous))
                    return;

                previous = value;
                api.Panel.message('uberbar', 'jabber_authentication', self.jabberAuthentication());
            }
        })();

        self.jabberAuthentication.subscribe(self.resetJabber);

        self.showConnecting = ko.observable(false);
        self.showReconnect = ko.observable(false);
        self.showError = ko.observable(false);

        self.showNewBuild = ko.observable(false);

        self.signalRecompute = ko.observable();
        self.welcomeVideoId = ko.observable('PgVIMcFlWvQ'); // old: vGGCeWLlFFI, wrHcJpGxcK4
        self.helpVideoId = ko.observable('1zedpeYS0_s'); //old: DGW5Nmwyeqc //new: E7Zp32Nlu7Q //newest: http://youtu.be/
        self.showHelpVideo = ko.observable(false);
        self.showVideoFromList = ko.observable(false);
        self.currentVideoId = ko.computed(function () { return (self.showHelpVideo()) ? self.helpVideoId() : self.welcomeVideoId() });

        self.videoDialogHeight = ko.computed(function () {
            self.signalRecompute(); /* create dependency */
            return window.innerHeight - 10;
        });
        self.videoDialogWidth = ko.computed(function () {
            self.signalRecompute(); /* create dependency */
            return window.innerWidth - 10;
        });
        self.videoHeight = ko.computed(function () {
            self.signalRecompute(); /* create dependency */
            return window.innerHeight - 230;
        });
        self.videoWidth = ko.computed(function () {
            self.signalRecompute(); /* create dependency */
            return window.innerWidth - 200;
        });

        self.isUberNetRegionAvailable = ko.computed(function () {
            var i;

            for (i = 0; i < self.uberNetRegions().length ; i++)
                if (self.uberNetRegions()[i].Name === self.uberNetRegion())
                    return true;

            return false;
        });

        self.showUberNetGames = ko.computed(function () {
            return self.hasUberNetRegion();
        });

        self.allowUbernetActions = ko.computed(function () {
            return self.uberId().length > 0;
        });

        self.allowNewOrJoinGame = ko.computed(function () {
            return self.allowUbernetActions() || self.useLocalServer();
        });

        self.videoLoaded = ko.observable(false);

        self.graphicsVendor = ko.observable().extend({ session: 'graphics_vendor' });

        var steamID = ko.pureComputed(function() {
            if (!self.useSteam())
                return null;
            var steamID = _.get(gEngineParams, ['steam', 'steamid']);
            if (!_.isString(steamID) || _.isEmpty(steamID))
                return null;
            return steamID;
        });

        self.gogId = ko.observable().extend({ session: 'gog_id' });
        self.gogPersonaName = ko.observable().extend({ session: 'gog_persona_name' });

        self.canCreateAnonymousAccount = ko.pureComputed(function () {
            return !_.isEmpty(steamID());
        });

        var updateSteamName = function(deferred, suffix)
        {
            var name = gEngineParams.steam.persona_name;
            if (suffix)
                name += ' (' +  suffix + ')';
            else
                suffix = 0;

            var retry = function() {
                if (suffix >= 99)
                    return false;

                console.warn("Name " + name + " taken. Trying another one.");
                suffix += 1;
                updateSteamName(deferred, suffix);

                return true;
            };

            engine.asyncCall('ubernet.call', '/GameClient/UpdateUserTitleDisplayName?' +  $.param({ DisplayName: name }), true)
                .done(function(data) {
                    var result = null;
                    try {
                        result = JSON.parse(data);
                    } catch (e) {
                        console.error("Unable to parse UpdateUserTitleDisplayName result: " + data);
                    }

                    if (!result || result.Result !== 'Success' || result.DisplayName !== name)
                    {
                        if (!result || !retry())
                        {
                            console.error("Failed to update display name to match Steam name (" + gEngineParams.steam.persona_name + "): " + data);
                            deferred.resolve();
                        }
                    }
                    else
                    {
                        self.displayName(result.DisplayName);
                        deferred.resolve();
                    }
                })
                .fail(function(data) {
                    var handled = false;
                    if (!_.isEmpty(data))
                    {
                        try {
                            var result = JSON.parse(data);
                            if (result && result.ErrorCode == 401 && result.Message === "NameNotAvailable")
                            {
                                handled = retry();
                            }
                        } catch (e) {
                            console.error("Unable to parse UpdateUserTitleDisplayName error: " + data);
                        }
                    }

                    if (!handled)
                    {
                        console.error("Failed to update display name to match Steam name (" + gEngineParams.steam.persona_name + "): " + data);
                        deferred.resolve();
                    }
                });
        };

        var finishAuthentication = function(data)
        {
            self.uberUserInfo(data);
            self.uberName(data.UberName);
            self.uberId(data.UberIdString);

            if (data.SessionTicket)
                self.jabberToken(data.SessionTicket);

            self.hasEverSignedIn(true);
            self.signedInToUbernet(true);
            self.mode(2);
            self.requestRegions();
            self.getGameWithPlayer();

            var catalogDeferred = $.Deferred();

            PlayFab.updateCatalog(function ()
            {
                api.content.catalogUpdated();

                _.forOwn(self.oneTimePopups, function(popup, name) { popup.setup(); });
                if (api.steam.hasClient() && !_.some(self.oneTimePopups, function(popup) { return popup.display(); }))
                    self.showRedirectToNewAppid(!api.content.ownsTitans() && api.steam.accountOwnsTitans());

                catalogDeferred.resolve();

                self.loadCommanderImages();
            });

            var connectionCompleteDeferred = catalogDeferred;
            var useSteamName = api.settings.getSynchronous('user', 'username_policy') === 'STEAM';

            if (useSteamName && self.useSteam() && !_.isEmpty(gEngineParams.steam.persona_name) && self.displayName() !== gEngineParams.steam.persona_name)
            {
                var displayNameDeferred = $.Deferred();
                updateSteamName(displayNameDeferred);
                connectionCompleteDeferred = $.when(catalogDeferred, displayNameDeferred);
            }

            connectionCompleteDeferred.always(function() {
                if (self.showConnecting()) {
                    self.showConnecting(false);
                    $("#connecting").dialog("close");
                }
            });
        };

        self.createAnonymousSteamAccount = function () {
            var steamIDStr = steamID();
            if (_.isEmpty(steamIDStr))
            {
                console.error("Got createAnonymousSteamAccount, but no Steam ID.");
                return;
            }

            var hexID = bigInt2str(str2bigInt(steamIDStr, 10), 16);
            /* Usernames are limited to 20 characters. 64 bit number in hex is up to 16. */
            var ubername = "steam" + hexID;
            /* Passwords are limited to 30 characters. */
            var password = UberUtility.randomString(26);

            var email = "steamanonymous+" + steamIDStr + "@uberent.com";

            engine.asyncCall("ubernet.createUberNetAccountViaSteam",
                             ubername,
                             email,
                             password,
                             password)
                .done(function (data) {
                    var data = JSON.parse(data);

                    console.log('createUberNetAccount done');
                    console.log(data);
                    finishAuthentication(data);
                })
                .fail(function (data) {
                    var r = JSON.parse(data);

                    function showErrorDialog(extra_info) {
                        /* we could also show the error message from backend (error.Message), however the client side messages for the error code are localized.
                           the client side messages were generated to match the backend messages. */
                        $("#errorText").text(extra_info);
                        $("#error").dialog('open');
                        self.showError(true);
                    }

                    if (r.ErrorCode === 6 && r.Errors && r.Errors.UserName) {
                        showErrorDialog(loc('!LOC:Unable to link your Steam account (username in use), contact us at __email__', { email: "support@planetaryannihilation.com" }));
                    } else if (r.ErrorCode === 7 && r.Errors && r.Errors.Email) {
                        showErrorDialog(loc('!LOC:Unable to link your Steam account (email address in use), contact us at __email__', { email: "support@planetaryannihilation.com" }));
                    } else if (r.ErrorCode === 400 && r.Errors && r.Errors.ConfirmPassword) {
                        showErrorDialog(loc('!LOC:Unable to link your Steam account, try restarting the game or contact us at __email__', { email: "support@planetaryannihilation.com" }));
                    } else if (r.ErrorCode === 400 && r.Errors && r.Errors.UserName) {
                        showErrorDialog(r.Errors.UserName[0]);
                    } else  if (r.ErrorCode === 400 && r.Errors && r.Errors.Email) {
                        showErrorDialog(loc('!LOC:Unable to link your Steam account (email address invalid), contact us at __email__', { email: "support@planetaryannihilation.com" }));
                    } else {
                        showErrorDialog(loc('!LOC:Unable to link your Steam account (unknown error __code__), contact us at __email__', { code: r.ErrorCode, email: "support@planetaryannihilation.com" }));
                    }
                });
        };

        function authenticateHelper(/* varargs */) {
            engine.asyncCall.apply(engine, arguments)
                .done(function (data_str) {
                    var data = parse(data_str);
                    finishAuthentication(data);

                    api.settings.load(true /* force */, false /* local */).then(function () {
                        api.settings.apply(['graphics', 'audio', 'camera', 'ui', 'server']);
                    });
                })
                .fail(function (error_str) {
                    var error = parse(error_str);
                    console.log('authenticateHelper : fail');
                    console.log(error);

                    self.signedInToUbernet(false);
                    self.hasCmdLineTicket(false);

                    $("#connecting").dialog("close");

                    function showErrorDialog(exit_on_close, extra_info) {
                        /* we could also show the error message from backend (error.Message), however the client side messages for the error code are localized.
                           the client side messages were generated to match the backend messages. */
                        $("#errorText").text(extra_info);
                        $("#error").dialog('open');
                        self.showError(true);
                    }
                    switch (error.ErrorCode) {
                        case -1: showErrorDialog(false, "Client Error -1."); break; /* Custom client error */
                        case -2: showErrorDialog(false, "Client Error -2."); break; /* Custom client error */
                        case -3: showErrorDialog(false, "Client Error -3."); break; /* Custom client error */
                        case -4: showErrorDialog(false, "Client Error -4."); break; /* Custom client error */
                        case -5: showErrorDialog(false, "Client Error -5: " + loc("!LOC:Invalid session ticket, please log in again.")); break; /* Custom client error */
                        case 1: showErrorDialog(false, loc("!LOC:Incorrect username or password. Please check your entry and try again.")); break; /* InvalidUsernameOrPassword */
                        case 2: /* UserNotLinkedToSteam */
                            if (self.canCreateAnonymousAccount())
                            {
                                self.createAnonymousSteamAccount();
                            }
                            else /* This shouldn't show up. */
                            {
                                showErrorDialog(false, loc("!LOC:There is a problem with Steam. Please restart Steam and try again, or contact us at __email__", { email: "support@planetaryannihilation.com" }));
                            }
                            break;
                        case 6: /* RegistrationIncomplete */
                            if (self.canCreateAnonymousAccount())
                            {
                                self.createAnonymousSteamAccount();
                            }
                            else /* This shouldn't show up. */
                            {
                                showErrorDialog(false, loc("!LOC:Oops! Your account seems to be in an invalid state. If you are a Steam user, please restart Steam and try again. If the problem persists, contact us at __email__", { email: "support@planetaryannihilation.com" }));
                            }
                            break;
                        case 3:
                            showErrorDialog(true, loc("!LOC:This shouldn't happen. Please contact us at  __email__", { email: "support@planetaryannihilation.com" }));
                            break; /* Not Possible */
                        case 4:
                            showErrorDialog(true, loc("!LOC:This shouldn't happen. Please contact us at  __email__", { email: "support@planetaryannihilation.com" }));
                            break; /* Not Possible */
                        case 5:
                            showErrorDialog(false, loc("!LOC:There is a problem with Steam. Please restart Steam and try again, or contact us at __email__", { email: "support@planetaryannihilation.com" }));
                            break; /* InvalidSteamTicket */
                        case 7:
                            showErrorDialog(true, loc("!LOC:Your account has been banned. If you believe this is in error, contact us at __email__", { email: "support@planetaryannihilation.com" }));
                            break; /* AccountBanned */
                        case 8:
                            self.openTitleActivationPopup();
                            break; /* TitleNotActivated */
                        case 9:
                            showErrorDialog(true, loc("!LOC:Oops! We can't find the game in your account.  If you are a Steam user, please restart Steam and try again.  If the problem persists, contact us at __email__", { email: "support@planetaryannihilation.com" }));
                            break; /* SteamApplicationNotOwned */

                        default: {
                            var errorCode = error.ErrorCode;
                            if (!errorCode)
                                errorCode = error_str;
                            else
                                errorCode = errorCode.toString();
                            var message = loc("!LOC:Unknown Error authenticating, possibly related to firewall or antivirus settings.  Please contact support if problem persists. (__error_code__)", { error_code: errorCode });
                            showErrorDialog(false, message);
                            break;
                        }

                    }
                });
        }

        self.authenticateWithCmdLineTicket = function () {
            authenticateHelper("ubernet.authenticateWithCmdLineTicket");
        }

        self.authenticateWithUberNetLogin = function () {
            authenticateHelper("ubernet.authenticateWithUberNetLogin",
                               self.uberName(),
                               self.password());
        }

        self.authenticateWithSteamTicket = function () {
            authenticateHelper("ubernet.authenticateWithSteamTicket");
        }

        self.ubernetLoginIn = function () {

            self.showConnecting(true);
            $("#msg_progress").text(loc("!LOC:Connecting to PA"));
            $("#connecting").dialog('open');

            if (self.hasCmdLineTicket())
                self.authenticateWithCmdLineTicket();
            else if (self.useSteam())
                self.authenticateWithSteamTicket();
            else
                self.authenticateWithUberNetLogin();
        };

        self.ubernetLogout = function () {
            self.mode(1);
            self.uberId('');
            self.jabberToken('');
            self.signedInToUbernet(false);
        };

        self.requestRegions = function () {
            engine.asyncCall("ubernet.getGameServerRegions").then(
                function (data, status) {
                    var i;

                    data = JSON.parse(data);

                    if (data.Regions) {
                        self.uberNetRegions([]);

                        for (i = 0; i < data.Regions.length; i++) {
                            self.uberNetRegions.push(data.Regions[i]);
                        }
                    }
                },
                function (error) {
                    console.log('regions:fail: ' + error);
                }
            );
        }

        self.rejoinGame = function () {
            self.showReconnect(false);

            self.gameHostname(null);
            self.gamePort(null);
            self.isLocalGame(false);
            self.serverType('uber');
            self.serverSetup(undefined);

// try to set game type, mod identifiers and uuid if we have matching reconnect info

            var reconnectToGameInfo = self.reconnectToGameInfo();

            var gameType = undefined;
            var mods = undefined;
            var uuid = '';

            if ( reconnectToGameInfo && reconnectToGameInfo.lobby_id == self.lobbyId() && reconnectToGameInfo.uberId == self.uberId() ) {
                gameType = reconnectToGameInfo.type;
                mods = reconnectToGameInfo.mods;
                uuid = reconnectToGameInfo.uuid;
            }

            self.gameType( gameType );
            self.gameModIdentifiers( mods );
            self.uuid( uuid );

            var params = {
                content: self.reconnectContent(),
            };
            window.location.href = 'coui://ui/main/game/connect_to_game/connect_to_game.html?' + $.param(params);
        };

        self.abandon = function () {
            api.net.removePlayerFromGame();
        }

        self.getGameWithPlayer = function ()
        {
            engine.asyncCall("ubernet.getGameWithPlayer").done(function (data)
            {
                data = JSON.parse(data);
                if (data.PlayerInGame)
                {
                    var mode = data.GameMode || '';

                    if (_.endsWith(mode, 'Ladder1v1'))
                    {
                        self.startMatchMaking();
                        return;
                    }

                    self.showReconnect(true);
                    self.lobbyId(data.LobbyID);

                    if (mode.indexOf(':') > 0)
                        self.reconnectContent(mode.substr(0, mode.indexOf(':')));
                    else
                        self.reconnectContent(null);

                    $("#reconnectDlg").dialog('open');
                }
            });
        }

        self.fetchStableBuild = function()
        {
            engine.asyncCall("ubernet.getCurrentClientVersion").then(function (data)
            {
                var old_version = self.stableBuildVersion();
                self.ubernetBuildVersion(data);
                self.stableBuildVersion(data);

                if (!DEV_MODE && self.buildNeedsUpdate() && old_version !== self.stableBuildVersion())
                {
                    self.showNewBuild(true);
                    $(".div_build_number_dialog").dialog('open');
                }
            });
        };

        self.getUbernetBuildNumber = self.fetchStableBuild;

        self.startCheckingBuildVersion = _.once(function()
        {
            // deprecated
        });

        // 1v1 ranked is now titans only

        self.playerRatingInfo = ko.observable({}).extend({ session: 'playerRatingInfo' });

        self.getPlayerStats = function ()
        {
            LeaderboardUtility.getPlayerStats(MatchmakingUtility.getMatchmakingStatsType(), api.net.uberId())
            .done(function (data){
                if (data)
                    self.playerRatingInfo(data);
            }).fail(function (data) {
                console.error('get player rank fail');
            });
        };

        self.getPlayerRank = self.getPlayerStats;

        self.allowUbernetActionsRule = ko.computed(function ()
        {
            if (self.allowUbernetActions())
                self.getPlayerRank();
            else
                self.playerRatingInfo({});
        });

        self.league = ko.computed(function()
        {
            var league = self.playerRatingInfo().League;
            if (league == undefined | league < -1 || league > 5)
                league = -1;
            return league;
        });

        self.showRanked = ko.computed( function()
        {
            return api.content.usingTitans();
        });

        self.disableRanked = ko.computed( function()
        {
            return !self.allowUbernetActions();
        });

        self.showRank = ko.computed(function () {
            return self.showRanked() && !self.disableRanked();
        });

        // ----- Last Edited System (System Designer dropdown) -----
        // User systems live in the IndexedDB 'misc' store (same source as load_planet).
        self.userSystems = ko.observableArray([]).extend({ db: { local_name: 'systems', db_name: 'misc' } });

        self.lastEditedSystem = ko.computed(function () {
            var systems = self.userSystems();
            if (!systems || !systems.length)
                return null;
            return systems[systems.length - 1]; // no edit timestamp stored; use most recent entry
        });

        self.lastEditedSystemName = ko.computed(function () {
            var s = self.lastEditedSystem();
            return (s && s.name) ? s.name : '';
        });

        self.hasLastEditedSystem = ko.computed(function () {
            return !!self.lastEditedSystemName();
        });

        self.openLastEditedSystem = function () {
            var s = self.lastEditedSystem();
            self.nextSceneUrl('coui://ui/main/game/system_editor/system_editor.html');
            var url = 'coui://ui/main/game/load_planet/load_planet.html';
            if (s && s.name)
                url += '?' + $.param({ autoLoadSystem: s.name });
            window.location.href = url;
        };

        self.showLeague = self.showRank;

        self.leagueSrc = ko.computed(function ()
        {
            return MatchmakingUtility.getSmallBadgeURL(self.league());
        });

        self.largeleagueSrc = ko.computed(function ()
        {
            return MatchmakingUtility.getBadgeURL(self.league());
        });

        self.leagueText = ko.computed(function ()
        {
            return loc('!LOC:__rank_title__ Rank', { rank_title: MatchmakingUtility.getTitle(self.league()) });
        });

        self.leagueTooltip = ko.computed(function () {
            return ['<div class="tooltip_league">',
                        '<img src="' + self.largeleagueSrc() + '" />',
                        '<div class="text">', self.leagueText(), '</div>',
                    '</div>'];
        });

        self.leagueInactiveDays = ko.computed( function()
        {
            var info = self.playerRatingInfo();

            if ( ! info )
                return undefined;

            if ( ! info.Inactive )
                return undefined;

            if ( info.InactiveDays )
                return info.InactiveDays;

            var lastMatchAt = info.LastMatchAt;

            if ( !lastMatchAt )
                return undefined;

            var last = Date.parse( lastMatchAt );

            if ( ! last )
                return undefined;

            var inactive = ( Date.now() - last - 14 * 24 * 60 * 60 * 1000 ) / ( 24 * 60 * 60 * 1000 );

            return inactive;
        });

        self.leagueOpacity = ko.computed( function()
        {
            var info = self.playerRatingInfo();

            if ( ! info || info.League == -1)
                return 0.4;

            if (info.League == 0)
                return Math.max( 0.4, info.GameCount / MatchmakingUtility.getMinimumGames() );

            if (!info.Inactive)
                return 1.0;

            var inactiveDays = self.leagueInactiveDays();

            if ( inactiveDays == undefined )
                return 0.4;

            if ( inactiveDays <= 0 )
                return 1.0;

            return opacity = Math.max( 0.4, 1 - inactiveDays / 14 );
        });

        self.ladderText = ko.computed( function()
        {
            if ( ! self.showRank() )
                return '';

            var info = self.playerRatingInfo();

            if ( ! info )
                return '';

            var league = info.League;

            if (league < 1)
                MatchmakingUtility.getTitle( league );

            var position = info.LeaguePosition;

            var inactiveDays = self.leagueInactiveDays();

            if ( league > 0 && position > 0 )
                return loc( '!LOC:#__position__ __league__ Rank', { position: position, league: MatchmakingUtility.getTitle( league ) } );

            if ( inactiveDays > 1 )
                return loc( '!LOC:Inactive for __inactive_days__ days', { inactive_days: Math.floor( inactiveDays ) } );

            return MatchmakingUtility.getTitle( league );

        });

        self.ladderTooltip = ko.computed( function()
        {
            var info = self.playerRatingInfo();

            if ( ! info )
                return undefined;

            var league = info.League;

            if (league < 1)
                return loc('!LOC:You need to play __number__ ranked games to receive a rank', { number: MatchmakingUtility.getMinimumGames() });

            var lastMatchAt = info.LastMatchAt;

            if ( !lastMatchAt )
                return '';

            var last = new Date( lastMatchAt );

            if ( ! last )
                return undefined;

            return loc( 'Last 1v1 ranked __date__', { date: last.toLocaleString() } );
        });

        self.ladderSeasonText = ko.computed(function()
        {
            return ['!LOC:Season ends __date__', { date: MatchmakingUtility.getSeasonEndDate() }];
        });

        self.navToServerBrowser = function () {

            if (self.maybeShowTutorialPopup())
                return;

            if (!self.allowNewOrJoinGame())
                return;

            self.redirectToServer(true);
            self.aiSkirmish(false);
            if (!model.hasUberNetRegion() || model.isUberNetRegionAvailable()) {
                model.inRegionSetup(false);
                window.location.href = 'coui://ui/main/game/server_browser/server_browser.html';
                return; /* window.location.href will not stop execution. */
            }
            else {
                model.inRegionSetup(true);
                $("#regionDlg").dialog('open');
            }
        }

        self.navToArmory = function()
        {
            window.location.href = 'coui://ui/main/game/armory/armory.html';
            return; /* window.location.href will not stop execution. */
        }

        self.navToReplayBrowser = function () {
            if (!self.allowUbernetActions())
                return;

            self.aiSkirmish(false);
            self.redirectToReplay(true);
            if (!model.hasUberNetRegion() || model.isUberNetRegionAvailable()) {
                model.inRegionSetup(false);
                window.location.href = 'coui://ui/main/game/replay_browser/replay_browser.html';
                return; /* window.location.href will not stop execution. */
            }
            else {
                model.inRegionSetup(true);
                $("#regionDlg").dialog('open');
            }
        }

        self.navToLoadSavedGame = function () {

            if (self.maybeShowTutorialPopup())
                return;

            window.location.href = 'coui://ui/main/game/save_game_browser/save_game_browser.html';
        }

        self.navToSettings = function () {
            window.location.href = 'coui://ui/main/game/settings/settings.html';
            return; /* window.location.href will not stop execution. */
        }

        self.mostRecentGame = SaveGameUtility.mostRecentGame;

        self.startMatchMaking = function (options) {

            if (self.maybeShowTutorialPopup())
                return;

            if (!self.allowUbernetActions())
                return;

            options = options || {};

            self.aiSkirmish(false);
            self.redirectToMatchMaking(true);
            if (model.isUberNetRegionAvailable()) {
                model.inRegionSetup(false);

                var skipGameCheck = ko.observable().extend({ session: 'matchmaking_skip_game_check' });
                skipGameCheck(!!options.skip_existing_game_check)

                window.location.href = 'coui://ui/main/game/matchmaking/matchmaking.html';
            }
            else {
                model.inRegionSetup(true);
                $("#regionDlg").dialog('open');
            }
        }

        self.navToLeaderBoard = function () {
            // if (!self.allowUbernetActions())
            //     return;

            window.location.href = 'coui://ui/main/game/leaderboard/leaderboard.html';
            return; /* window.location.href will not stop execution. */
        };

        self.navToGuide = function () {
            window.location.href = 'coui://ui/main/game/guide/guide.html';
            return; /* window.location.href will not stop execution. */
        };


        self.showSinglePlayerMenu = ko.observable(false);
        self.toggleSinglePlayerMenu = function () {
            if (!self.allowNewOrJoinGame())
                return;
            self.showSinglePlayerMenu(!self.showSinglePlayerMenu());
            self.showMultiplayerMenu(false);
        };
        self.showMultiplayerMenu = ko.observable(false);
        self.toggleMultiplayerMenu = function () {
            if (!self.allowNewOrJoinGame())
                return;
            self.showMultiplayerMenu(!self.showMultiplayerMenu());
            self.showSinglePlayerMenu(false);
        };

        self.hideSubMenus = function(data, event) {
            var topBar = document.getElementById("top-bar");
            if (topBar && topBar.contains(event.target))
                return;

            self.showPlayMenu(false);
            self.showLearnMenu(false);
            self.showModsMenu(false);
            self.showSystemMenu(false);

            // Collapse any open news article if click lands outside the news panel
            var newsEl = document.getElementById("news");
            if (self.expandedNewsIndex &&
                self.expandedNewsIndex() !== null &&
                !(newsEl && newsEl.contains(event.target))) {
                self.expandedNewsIndex(null);
            }
        };

        self.showPlayMenu = ko.observable(false);
        self.togglePlayMenu = function() {
            if (!self.allowNewOrJoinGame()) return;
            self.showPlayMenu(!self.showPlayMenu());
            self.showLearnMenu(false);
            self.showModsMenu(false);
            self.showSystemMenu(false);
        };

        self.showLearnMenu = ko.observable(false);
        self.toggleLearnMenu = function() {
            self.showLearnMenu(!self.showLearnMenu());
            self.showPlayMenu(false);
            self.showModsMenu(false);
            self.showSystemMenu(false);
        };

        self.showModsMenu = ko.observable(false);
        self.toggleModsMenu = function() {
            self.showModsMenu(!self.showModsMenu());
            self.showPlayMenu(false);
            self.showLearnMenu(false);
            self.showSystemMenu(false);
        };

        self.showSystemMenu = ko.observable(false);
        self.toggleSystemMenu = function() {
            self.showSystemMenu(!self.showSystemMenu());
            self.showPlayMenu(false);
            self.showLearnMenu(false);
            self.showModsMenu(false);
        };

        self.newsExpanded = ko.observable(true);
        self.toggleNewsExpanded = function() {
            self.newsExpanded(!self.newsExpanded());
        };

        self.navToCommunityMods = function() {
            window.location.href = 'coui://ui/main/game/community_mods/community-mods.html';
        };

        // Deep-link a featured mod to its page in the Community Mods manager.
        // Stash the identifier; the manager selects it on load (falls back to just
        // opening the manager on builds that don't read this).
        self.navToCommunityMod = function(mod) {
            if (mod && mod.identifier)
                sessionStorage.community_mods_open_mod = mod.identifier;
            self.navToCommunityMods();
        };

        self.navToWebGames = function() {
            engine.call('web.launchPage', 'https://ggleaderboards.com/lobby/');
        };

        // Featured Mods panel — populated client-side from the community-mods cache:
        // the curated "recommended" list, falling back to most-recently-updated mods.
        self.featuredMods = ko.observableArray([]);

        // Curated featured mods, resolved against the Available catalog ONLY
        // (CommunityModsManager.availableMods) — not locally installed mods.
        // Each entry is matched by identifier first, then by display-name substring.
        var FEATURED_LIST = [
            { ids: ['com.pa.legion-expansion-server', 'com.pa.legion-expansion'], match: ['legion expansion'] },
            { ids: ['com.pa.ferretmaster.bugs'], match: ['bugs faction', 'bugs'] },
            { match: ['more pew pew', 'pew pew'] },
            { ids: ['com.pa.nik.exiles', 'com.pa.nik.exiles_dev', 'com.pa.nik.exiles_client_dev'], match: ['exiles server', 'exiles'] },
            { ids: ['com.pa.quitch.gwaioverhaul'], match: ['gwaio', 'galactic war ai'] }
        ];

        self.updateFeaturedMods = function() {
            if (!window.CommunityModsManager || !CommunityModsManager.availableMods)
                return;

            var pool = CommunityModsManager.availableMods() || [];
            if (!pool.length)
                return;

            var byId = {};
            _.forEach(pool, function(m) { if (m && m.identifier) byId[m.identifier] = m; });

            var result = [];
            _.forEach(FEATURED_LIST, function(entry) {
                var found = null;

                if (entry.ids) {
                    for (var i = 0; i < entry.ids.length && !found; i++)
                        found = byId[entry.ids[i]] || null;
                }

                if (!found && entry.match) {
                    var needles = _.isArray(entry.match) ? entry.match : [entry.match];
                    for (var n = 0; n < needles.length && !found; n++) {
                        var needle = needles[n].toLowerCase();
                        found = _.find(pool, function(m) {
                            return m && m.display_name && m.display_name.toLowerCase().indexOf(needle) !== -1;
                        }) || null;
                    }
                }

                if (found && result.indexOf(found) === -1)
                    result.push(found);
            });

            self.featuredMods(result);
        };

        if (window.CommunityModsManager && CommunityModsManager.availableMods) {
            CommunityModsManager.availableMods.subscribe(self.updateFeaturedMods);
            $.when(CommunityModsManager.availableMods.ready).always(self.updateFeaturedMods);
        }

        self.galacticWarMode = ko.observable('');
        this.navToGalacticWar = function (mode) {

            if (self.maybeShowTutorialPopup())
                return;

            self.aiSkirmish(false);
            self.redirectToGalacticWar(true);
            if (model.useLocalServer() || model.isUberNetRegionAvailable()) {
                model.inRegionSetup(false);
                var params = {};
                if (!_.isEmpty(self.galacticWarMode()))
                    params['mode'] = self.galacticWarMode();
                else
                    params['content'] = api.content.activeContent();
                window.location.href = 'coui://ui/main/game/galactic_war/gw_start/gw_start.html?' + $.param(params);
                return; /* window.location.href will not stop execution. */
            }
            else {
                model.inRegionSetup(true);
                $("#regionDlg").dialog('open');
            }
        }
        self.navToAISkirmish = function () {

            if (self.maybeShowTutorialPopup())
                return;

            self.aiSkirmish(true);
            self.redirectToAISkirmish(true);
            if (self.useLocalServer() || self.isUberNetRegionAvailable()) {
                self.inRegionSetup(false);
                self.lastSceneUrl(window.location.href);

                var params = {
                    action: 'start',
                    content: api.content.activeContent(),
                };

                if (self.useLocalServer())
                    params['local'] = true;

                window.location.href = 'coui://ui/main/game/connect_to_game/connect_to_game.html?' + $.param(params);
                return;
            }
            else {
                model.inRegionSetup(true);
                $("#regionDlg").dialog('open');
            }
        };

        this.navToNewPlanet = function () {
            window.location.href = 'coui://ui/main/game/system_editor/system_editor.html';
            return; /* window.location.href will not stop execution. */
        }

        this.navToEditPlanet = function () {
            self.nextSceneUrl('coui://ui/main/game/system_editor/system_editor.html');
            window.location.href = 'coui://ui/main/game/load_planet/load_planet.html';
            return; /* window.location.href will not stop execution. */
        }

        self.finishRegionSetup = function () {
            model.uberNetRegion(model.selectedUberNetRegion());

            if (!self.uberNetRegion() || !self.isUberNetRegionAvailable())
                return; /* do nothing */

            if (self.redirectToServer())
                return self.navToServerBrowser();

            if (self.redirectToCustomGame())
                return self.navToCustomGame();

            if (self.redirectToReplay())
                return self.navToReplayBrowser();

            if (self.redirectToGalacticWar())
                return self.navToGalacticWar();

            if (self.redirectToAISkirmish())
                return self.navToAISkirmish();

            if (self.redirectToMatchMaking())
                return self.startMatchMaking();
        }

        self.showCredits = function () {
            $(".div_credits_dialog").dialog({ autoOpen: true, height: 'auto', position: {  my: "top", at: "top", of: window }} );
            $('.ui-widget-overlay').on("click", function() {
                $(".div_credits_dialog").dialog("close");
                $('.ui-widget-overlay').off("click");
            });
        };
        self.launchCredits = function () {
            self.galacticWarMode('credits');
            self.navToGalacticWar();
        };

        self.showKickstarters = function () {
            $(".div_kickstarter_dialog").dialog('open');
            $('.ui-widget-overlay').on("click", function() {
                $(".div_kickstarter_dialog").dialog("close");
                $('.ui-widget-overlay').off("click");
            });
        }

        self.liveStreams = ko.observableArray([]);
        self.twitchLiveStream = self.liveStreams;

        self.liveStreamsCount = ko.computed(function()
        {
            return self.liveStreams().length;
        });

        self.noLiveStreams = ko.computed(function()
        {
            return self.liveStreamsCount() == 0;
        });

        self.liveStreamsReady = ko.observable(false);
        self.twitchChannelsReady = self.liveStreamsReady;

        self.fetchLiveStreams = function ()
        {
            $.getJSON('https://ggleaderboards.com/api/v1/stream/list').then(function(streams)
            {   
                if(streams !== undefined){streams = streams.data}
                if (!_.isArray(streams))
                    streams = [];
                _.forEach(streams,function(stream){
                    stream.channel_display_name = stream.user_name
                    stream.stream_title = stream.title
                    stream.channel_url = stream.stream_url
                    stream.preview_url_large = stream.thumbnail_url.replace("{width}","440")
                    stream.preview_url_large = stream.preview_url_large.replace("{height}","248")
                })
                self.liveStreams(streams);
            }, function()
            {
                self.liveStreams([]);
            }).always(function()
            {
                self.liveStreamsReady(true);
            });
        };

        self.fetchTwitchChannels = self.fetchStreams;

        self.communityVideos = ko.observableArray();

        self.hasCommunityVideos = ko.pureComputed(function()
        {
            return self.communityVideos().length > 0;
        });

        self.fetchCommunityVideos = function()
        {
            $.getJSON('https://ggleaderboards.com/api/v1/youtube-video/list').done(function(videos)
            {
                if (!_.isArray(videos))
                    videos = [];

                _.forEach(videos, function(video){
                    video.thumbnail = "https://img.youtube.com/vi/"+video.videoId+"/0.jpg"
                })
                self.communityVideos(videos);
            });
        }

        self.openCommunityVideo = function(data)
        {
            var url = data.url;

            if (!url)
                url = 'https://www.youtube.com/embed/' + data.videoId + '?rel=0&autoplay=1';

            engine.call('web.launchPage', url);
        }

        self.hasShownOfflinePlayDialog = ko.observable(false).extend({ local: 'hasShownOfflinePlayDialog' });
        self.maybeShowOfflinePlayDialog = function() {
            // 32-bit users.
            if (!self.localServerAvailable())
            {
                if (!self.hasShownOfflinePlayDialog())
                {
                    self.hasShownOfflinePlayDialog(true);
                    $('#offlineUnavailable').modal('show');
                }
                return;
            }

            var setting = self.localServerSetting();
            if (setting === 'OFF' || setting === 'ON' || self.localServerRecommended())
            {
                self.hasShownOfflinePlayDialog(false);
                return;
            }

            if (!self.hasShownOfflinePlayDialog())
            {
                self.hasShownOfflinePlayDialog(true);
                $('#offlineInitiallyDisabled').modal('show');
            }
        };

        self.openOfflineUnavailableMoreInfo = function () {
            engine.call('web.launchPage', 'https://support.planetaryannihilation.com/kb/?a=search&q=Offline+Play+Disabled');
            $("#offlineUnavailable").modal('hide');
            $("#offlineInitiallyDisabled").modal('hide');
        };

        self.enableOfflinePlay = function() {
            self.localServerSetting('ON');
            api.settings.save();
            $("#offlineInitiallyDisabled").modal('hide');
        };

        self.graphicsVendorDescription = ko.pureComputed(function() {
            var vendor = self.graphicsVendor();
            if (vendor === "amd")
                return "AMD/ATI";
            if (vendor === "intel")
                return "Intel";
            if (vendor === "nvidia")
                return "NVIDIA";
            return null;
        });

        self.graphicsVendorDriverWebsite = ko.pureComputed(function() {
            var vendor = self.graphicsVendor();
            if (vendor === "amd" || vendor === "amdati" )
                return "http://support.amd.com/en-us/download";
            if (vendor === "intel")
                return "https://downloadcenter.intel.com/";
            if (vendor === "nvidia")
                return "http://www.nvidia.com/Download/index.aspx?lang=en-us";
            return null;
        });

        $("#graphicsDriverCrash").modal();
        $("#graphicsDriverCrash").on('hidden.bs.modal', function (e) {
            api.game.clearCrashReason();
            self.maybeShowOfflinePlayDialog();
        });

        self.maybeShowCrashDialog = function() {
            api.game.getCrashReason().then(function(reason) {
                if (reason === 'opengl_driver' && self.graphicsVendorDriverWebsite() !== null)
                    $("#graphicsDriverCrash").modal('show');
                else
                {
                    api.game.clearCrashReason();
                    self.maybeShowOfflinePlayDialog();
                }
            })
            .fail(function() {
                self.maybeShowOfflinePlayDialog();
            });
        };

        self.openGraphicsVendorWebsite = function() {
            engine.call('web.launchPage', self.graphicsVendorDriverWebsite());
        };

        self.openForumWebsite = function()
        {
            engine.call('web.launchPage', 'https://forums.planetaryannihilation.com/');
        };

        self.communityTabGroup = ko.observable('news').extend({ local: 'community_tab_group' });

        // Close the news reader whenever another tab takes over the left panel
        self.communityTabGroup.subscribe(function (tab) {
            if (tab !== 'news' && self.expandedNewsIndex && self.expandedNewsIndex() !== null)
                self.expandedNewsIndex(null);
        });

        self.clearCommunityTabGroup = function()
        {
            self.communityTabGroup(null);
        };

        self.showingNewsTab = ko.pureComputed(function()
        {
            return self.communityTabGroup() == 'news';
        });

        self.showUpdate = self.showingNewsTab;

        self.toggleNewsTab = function()
        {
            if (self.showingNewsTab())
                self.communityTabGroup(null);
            else
                self.communityTabGroup('news');
        };

        self.toggleUpdateTab = self.toggleNewsTab;

        self.showingVideosTab = ko.pureComputed(function ()
        {
            return self.communityTabGroup() == 'videos';
        });

        self.showVideo = self.showingVideosTab;

        self.toggleVideosTab = function()
        {
            if (self.showingVideosTab())
                self.communityTabGroup(null);
            else
                self.communityTabGroup('videos');
        };

        self.showingLiveStreamsTab = ko.pureComputed(function ()
        {
            return self.communityTabGroup() == 'streams';
        });

        self.showTwitch = self.showingLiveStreamsTab;

        self.toggleLiveStreamsTab = function()
        {
            if (self.showingLiveStreamsTab())
                self.communityTabGroup(null);
            else
                self.communityTabGroup('streams');
        };

        self.liveStreamClicked = function(data)
        {
            var url = data.channel_url;

            if ( url )
                engine.call( 'web.launchPage', url );
        };

        self.toggleTwitchTab = self.toggleLiveStreamsTab;

        self.showingLeaderboardTab = ko.pureComputed(function ()
        {
            return self.communityTabGroup() == 'leaderboard';
        });

        self.showLeaderboard = self.showingLeaderboardTab;

        self.toggleLeaderboardTab = function()
        {
            if (self.showingLeaderboardTab())
                self.communityTabGroup(null);
            else
                self.communityTabGroup('leaderboard');
        }

        // Useful Links — shown in the left panel (social button toggles it)
        self.showingLinksTab = ko.pureComputed(function ()
        {
            return self.communityTabGroup() == 'links';
        });

        self.toggleLinksTab = function()
        {
            if (self.showingLinksTab())
                self.communityTabGroup(null);
            else
                self.communityTabGroup('links');
        }

        self.openOfficialSupport = function ()
        {
            engine.call( 'web.launchPage', 'https://support.planetaryannihilation.com/' );
        }

        self.openOfficialGuides = function ()
        {
            engine.call( 'web.launchPage', 'https://planetaryannihilation.com/guides/' );
        }

        self.openOfficialDiscord = function()
        {
            engine.call( 'web.launchPage', 'https://discord.gg/pa' );
        }

        self.openPapedia = function()
        {
            engine.call( 'web.launchPage', 'https://pa-pedia.com' );
        }

        self.openPlayerProfiles = function()
        {
            engine.call( 'web.launchPage', 'https://ggleaderboards.com/search' );
        }

        self.openPSChatWeb = function()
        {
            engine.call( 'web.launchPage', 'https://pachat.eu/Chat' );
        }

        self.newsReady = ko.observable(false);
        self.hasUpdatePost = self.newsReady;

        self.newsTitle = ko.observable();
        self.updateTitle = self.newsTitle;

        self.newsUrl = ko.observable();
        self.updateUrl = self.newsUrl;

        self.newsAuthor = ko.observable();
        self.updateAuthor = self.newsAuthor;

        self.newsDate = ko.observable();
        self.updateDate = self.newsDate;

        self.openNewsUrl = function(e)
        {
            var url = self.newsUrl();

            if (url)
                engine.call( 'web.launchPage', url );

            return false;
        }

        self.openUpdateUrl = self.openNewsUrl;

        self.processNewsContent = function(html)
        {
            var content = $.parseHTML(html);

            $(content).find('a').each(function ()
            {
                $(this).click(function ()
                {
                    if (this.href)
                        engine.call('web.launchPage', this.href);
                    return false;
                });
            });

            return content;
        }

        // ─── News article list state ──────────────────────────────────────────
        // Placed here so communityTabGroup (defined ~line 1868) and
        // processNewsContent (defined just above) are both already available.
        self.newsItems = ko.observableArray([]);
        self.expandedNewsIndex = ko.observable(null);

        self.expandedNewsArticle = ko.computed(function () {
            var idx = self.expandedNewsIndex();
            var items = self.newsItems();
            if (idx === null || idx === undefined || !items[idx]) return null;
            return items[idx];
        });

        self.expandNewsArticle = function (item, idx) {
            if (self.expandedNewsIndex() === idx) {
                self.expandedNewsIndex(null);
            } else {
                // Switch to news tab so Twitch/Videos/etc close
                self.communityTabGroup('news');
                self.expandedNewsIndex(idx);
            }
        };

        self.openExpandedArticleUrl = function () {
            var article = self.expandedNewsArticle();
            if (article && article.url)
                engine.call('web.launchPage', article.url);
            return false;
        };

        // Inject article HTML into the active card's .news-content div.
        // KO's visible binding needs a tick to render the body before we can target it.
        self.expandedNewsIndex.subscribe(function (idx) {
            setTimeout(function () {
                // Clear all cards first
                $('#news-articles-list .news-content').empty();
                if (idx !== null && idx !== undefined && self.newsItems()[idx]) {
                    var item = self.newsItems()[idx];
                    var processed = self.processNewsContent(item.contentHtml || '');
                    // Target the nth card's .news-content
                    $('#news-articles-list .news-article-card').eq(idx)
                        .find('.news-content').empty().append(processed);
                }
            }, 10);
        });
        // ─────────────────────────────────────────────────────────────────────

        // ===== FEATURED NEWS (local, ES5) — remove once the pa_update bucket carries this post =====
        // Baked in so the Galactic War Co-op update shows even though the remote feed (pa_update)
        // hasn't been updated yet. Shown first; de-duped against the feed by url. Content is a plain
        // ASCII-escaped string (no ES6 template literal) to match PA's UI engine.
        self.FEATURED_NEWS = [
            {
                title: "The World Builders Update",
                url: "https://store.steampowered.com/news/app/386070/view/392539724814746067?l=english",
                timestamp: 1797545621,
                content: "<h2>The World Builders Update</h2>" +
                    "<p>This major update brings a substantial System Designer overhaul, new gameplay mechanics, economy and balance changes, Ranked Season 17, and a wide range of fixes and improvements.</p>" +
                    "<h3>System Designer and maps</h3><ul>" +
                    "<li>Five new symmetry types: antipodal, point axis, rotational, dihedral and dihedral mirrored. Rotational and dihedral symmetry can be repeated 2 to 12 times.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/052f4d2a2840de133efc1a1f81f91f53f741f512.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li>" +
                    "<li>Independent mirroring for terrain, height adjustments, CSG, trees and rocks, metal spots and starts.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/be769ab5fd9d40ec759b25b8887d6e30e86719f1.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li>" +
                    "<li>Edit height adjustments, add geothermal energy spots, and place units or structures for players, neutral armies and hostile armies. Unit health can also be set to create wreckage.</li>" +
                    "<li>Improved CSG controls, editable landing-zone order and an axis-grid toggle. Fixes address lost CSG/metal placements, CSG checkbox saving, planet deletion and landing-zone shuffle settings.</li>" +
                    "<li>Maps can include neutral and hostile armies, pre-placed units and wreckage. Map-unit ghosts and spectator vision controls are also improved.</li></ul>" +
                    "<h3>New gameplay and economy</h3><ul>" +
                    "<li>Commanders, Colonels, Stitch, Mend and Barnacle can capture completed enemy or neutral units. Damaged targets are captured faster; capture progress decays after the beam stops.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/ae2e2916a0997e931996b71707d21767daf4ed1f.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li>" +
                    "<li>Combat fabricators assist factory production at half build speed, metal use and energy use.</li>" +
                    "<li>Commanders can build Advanced Metal Extractors. New geothermal energy spots support Geothermal Plants, which produce 3000 energy and 12 metal per second.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/2ce91bf641d3971ae0f40729d2b2a87fcd0847d1.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li>" +
                    "<li>Reclaim values and economy readouts are corrected, and metal-only weapons are no longer slowed by energy stalling.</li>" +
                    "<li>A team-colour option switches between personal and diplomatic-group colours, with configurable self, ally, enemy, neutral and hostile colours.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/04e3e0efbedd4fa79638bedd40b0b06eb1d85aa4.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li></ul>" +
                    "<h3>Ranked Season 17 and Galactic War</h3><ul>" +
                    "<li>Season 17 runs December 17 through March 15, with a rating reset and new maps. New maps include High Impact, Nomad, Pier LE, Pontoon, Shallows LE, Sunken City and The Dowry; Forager and Trench are updated, with 11 returning maps.</li>" +
                    "<li>Matchmaking prioritizes fairer pairings and longest-waiting players; short games now count fully toward ratings.</li>" +
                    "<li>Faction and server mods can be used in Galactic War, including Co-op.<img src=\"https://clan.fastly.steamstatic.com/images//9833776/92e43f2319279a93eca90226ae6d6f406300e67c.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li></ul>" +
                    "<h3>Balance, AI and quality of life</h3><ul>" +
                    "<li>Balance updates cover the Commander, economy structures, air, land and naval units, including capture values, Advanced Metal Extractor output and Icarus performance.</li>" +
                    "<li>AI improvements include geothermal construction, better map-army handling, attacks across reachable layers, alliance-change awareness and improved saved-game behavior.</li>" +
                    "<li>New VSync options, clearer right-click order previews, improved sandbox controls, clearer version-mismatch messages and a windowed launch option.</li>" +
                    "<li>OpenAL is available as an optional Windows/Linux audio backend; macOS Apple Silicon gains native Steam login, overlay and networking.</li></ul>" +
                    "<h3>Bug fixes and stability</h3><p>Fixes cover builder assistance and reclaim, fog-of-war ghosts, saves and replays, planet consistency, server freezes and multiplayer disconnects, particle effects, broken mods, Galactic War Co-op, input handling and platform-specific issues across Windows, Linux, macOS and Wine/Proton.</p>" +
                    "<p>Use <strong>Read Full Post</strong> below for the complete patch notes and detailed unit balance changes.</p>"
            },
            {
                title: "New Mechanics, Re-balance and Ranked Season 16",
                url: "https://store.steampowered.com/news/app/386070",
                timestamp: 1784937600,
                content: "<img src=\"coui://ui/main/game/start/img/news_icarus_header.png\" style=\"max-width:100%;height:auto;display:block;margin:0 0 0.6em;\"><h2>New Mechanics, Re-balance and Ranked Season 16</h2><p><em>Updates 124666 and 124667</em></p><p>Greetings Commanders,</p><p>Since the release of Co-op Galactic War our primary focus has been on fixing bugs and improving the overall experience. With much of that work behind us, we can finally treat you to a new ranked season and some major balance changes.</p><h3>Ranked Season 16</h3><img src=\"coui://ui/main/game/start/img/news_ranked_icons_banner.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"><p>This ranked season will run between July to October.</p><p>Want to escape Bronze and brag to all your friends how much better of a commander you are? Check out the <a href=\"https://planetaryannihilation.com/guides/climbing-the-skills-pyramid/\">official guide</a> or get free coaching in the <a href=\"https://discord.gg/pa\">Discord</a>.</p><p><strong>2 New Maps:</strong></p><ul><li>Skaro by PhyrricVictory</li><li>Outreach by MournfulEagle</li></ul><p><strong>16 Returning maps from previous seasons:</strong></p><ul><li>Alloy</li><li>Aquilaris</li><li>Basilica</li><li>Bayrange</li><li>Classy barren</li><li>Dire strait</li><li>Faren</li><li>Friction</li><li>Lugaan</li><li>Molten Fortress</li><li>Mukden</li><li>Phang Shores</li><li>Plenty</li><li>Scavanger's recluse</li><li>Twin Peaks</li><li>Superbowl</li></ul><h3>Experimental Reworks</h3><ul><li><strong>Helios</strong> — the Helios Orbital Titan now crashes into the ground, dealing damage in a medium area around the crash site.<img src=\"coui://ui/main/game/start/img/news_helios.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Icarus</strong> — now fires lightning bolts that chain between air targets.<img src=\"coui://ui/main/game/start/img/news_icarus.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Stinger</strong> — now slows down significantly while firing, but moves faster overall and fires high-damage short range missiles.</li><li><strong>Dox</strong> — can now shoot while transported inside Pelicans.</li></ul><h3>Bugfixes</h3><ul><li>Continual shooting at wreckage edge case fixed.</li><li><code>merged</code> and <code>flooded</code> CSG parameters in system editor now work correctly.</li><li>Fixed Eradication mode bug where the game won't end after killing all enemies.</li><li>The Zeus titan's crash weapon will now trigger at the crash site instead of at the point where the Zeus titan died.</li><li>Performance optimisation: the pathfinder algorithm will fail more gracefully when the sim speed is overburdened (less units pathing under terrain, teleporting, etc.)</li><li>Fixed an issue where you can connect to a game before it is ready to receive connections, resulting in the player getting stuck connecting.</li></ul><h3>GW Co-Op Fixes</h3><ul><li>Fixed an issue where surrendering would clear out your data, causing the continue war flow to drop players.</li><li>Deleting tech no longer clears your list of subcommanders until a reload of the save is done.</li></ul><h3>Quality of Life Improvements</h3><ul><li>Direct Connect button added to help with users who struggle to reconnect to a lobby if they crash or briefly lose internet connection. If you are struggling with these issues, ask for help on the <a href=\"https://discord.gg/pa\">Discord</a>!</li></ul><h3>Mod Support</h3><ul><li>The <code>death_weapon</code> on flying units gained an additional <code>impact_ammo_spec</code> which triggers in addition to <code>air_ammo_spec</code> when the wreckage hits the ground after dying midair.</li></ul><h2>Detailed Balance Changes</h2><h3>Commander</h3><p><strong>Anti-Air Ammo</strong><br><code>splash_radius</code> increased from 0.75 to 1.5<br><code>initial_velocity</code> increased from 125 to 150<br><code>max_velocity</code> increased from 125 to 150<br><code>lifetime</code> increased from 2 to 2.5</p><p><em>The commander's AA is meant to be a formidable weapon, but in reality it's relatively weak against T1 air due to its low RoF and significant overkill. This buff should make commanders slightly better at surviving air snipes when the incoming air is clustered too tightly.</em></p><h3>Air</h3><p><strong>Bumblebee</strong><br><code>splash_damage</code> decreased from 75 to 50<br><code>splash_radius</code> increased from 10 to 12</p><p><em>Trades raw splash damage for a wider blast. Bumblebees keep their area denial against clumped bots while doing less damage to more durable tanks. We will be keeping extra-careful track of this change to make sure it doesn't invalidate T1 air use.</em></p><p><strong>Icarus</strong><br><code>build_metal_cost</code> increased from 125 to 150<br><code>max_health</code> increased from 40 to 50<br><code>aggressive_distance</code> increased from 60 to 90<br><code>damage</code> decreased from 25 to 20<br><code>ammo_chain_jumps</code> added and set to 3<br><code>ammo_chain_range</code> added and set to 30<br><code>ammo_capacity</code> decreased from 1500 to 900<br><code>ammo_demand</code> increased from 100 to 300<br><code>ammo_per_shot</code> increased from 300 to 900<br><code>max_range</code> increased from 70 to 105<br><code>yaw_rate</code> increased from 180 to 720<br><code>target_layers</code> changed to Air only (<code>target_priorities</code> removed)<br><code>sim_impact_effect</code> added<br>Description updated</p><p><em>Icarus have had the unique combination of being cheap and reliable enough to completely shut down early game land-only aggression, especially in 1v1s. In combination with the cheap energy and fab snipe potential they gave, no-air openings are not viable. This rework completely changes the role and playstyle of Icarus: they now fire a medium range anti-air lightning that will jump to up to 3 extra targets. Swarms of Icarus will be particularly effective at zoning-out an airspace, but their low health and move speed make them poor escorts.</em></p><p><strong>Pelican</strong><br><code>max_health</code> decreased from 150 to 125<br><code>transporter/fire_while_loaded</code> added, enabled for <code>Bot &amp; Basic &amp; Amphibious</code><br><code>transporter/load_range</code> added and set to 20<br>Dummy targeting weapon added (<code>max_range</code> 75, targets land/sea/underwater)<br><code>targeting_move_speed_multiplier</code> / <code>firing_move_speed_multiplier</code> set to 0.75</p><p><em>Pelicans have two major issues: they are extremely durable for their cost, and are very effective at \"hot drops\" — deploying Infernos, Boombots or Vanguards within AA range. To address that, Pelicans now have less HP and will now lose 25% of their speed when near enemy ground units. This change aims to make them more vulnerable on approach while retaining the ability to move fabs and troops to areas not guarded by AA. As a minor compensation buff, Dox loaded in Pelicans can now shoot while airborne, allowing for some of the gunship functionality of Icarus to be retained, at a higher cost.</em></p><p><strong>Air Fabber</strong><br><code>move_speed</code> decreased from 35 to 30<br><code>acceleration</code> decreased from 35 to 30<br><code>break</code> decreased from 35 to 30</p><p><em>Air fabricators are extremely quick to snatch uncontested metal in the mid and late game. This minor nerf aims to increase the time it takes for them to pay for themselves and increase their window of vulnerability.</em></p><p><strong>Wyrm</strong><br><code>damage</code> decreased from 5000 to 2500<br><code>splash_damage</code> decreased from 5000 to 2500<br><code>ammo_per_shot</code> decreased from 1500 to 750<br><code>rate_of_fire</code> increased from 0.4 to 1<br><code>maintain_priority_target</code> added and set to <code>false</code><br><code>mesh_bounds</code> updated from [14, 7.5, 2.6] to [12, 20, 8]</p><p><em>The Wyrm has always been a bit of a one-trick pony, only ever being used for commander/anti-nuke snipes. This change effectively doubles its rate of fire while halving its damage, making Wyrms waste a lot less of their DPS in overkill and turning them into devastating anti-base bombers.</em></p><p><strong>Zeus</strong><br><code>death_weapon</code> changed from <code>ground_ammo_spec</code> to <code>impact_ammo_spec</code><br>Death weapon <code>damage_volume/delay</code> removed<br>Death weapon <code>ignore_shields</code> added and set to <code>true</code><br>Death weapon <code>impact_decals</code> added (scorch)</p><p><em>Minor quality of life fix, the Zeus titan's crash explosion will now correctly trigger at the crash-site.</em></p><h3>Land</h3><p><strong>Boom</strong><br><code>max_health</code> increased from 10 to 20</p><p><em>Over the years the repeated buffs to Strykers and Sparks have left the Boom as a niche snipe unit that rarely sees much use against armies. This change aims to return the boombot back to a more conventional anti-vehicle role.</em></p><p><strong>Spark</strong><br><code>splash_damage</code> increased from 50 to 60<br><code>full_damage_splash_radius</code> increased from 2 to 5<br><code>ammo_demand</code> decreased from 200 to 100<br><code>ammo_capacity</code> decreased from 400 to 200<br><code>ammo_per_shot</code> decreased from 400 to 200</p><p><em>Minor AoE buff to strengthen Sparks against Dox and Strykers in the mid-late game. Significant decrease to the energy draw should make them less of a burden on the economy in the early-mid game.</em></p><p><strong>Stinger</strong><br><code>build_metal_cost</code> decreased from 120 to 110<br><code>damage</code> increased from 10 to 30<br><code>rate_of_fire</code> decreased from 1.5 to 0.5<br><code>max_range</code> decreased from 90 to 75<br><code>initial_velocity</code> decreased from 200 to 120<br><code>max_velocity</code> decreased from 200 to 120<br><code>move_speed</code> increased from 16 to 18<br><code>acceleration</code> increased from 120 to 180<br><code>break</code> increased from 120 to 180<br><code>firing_move_speed_multiplier</code> added and set to 0.45<br><code>firing_disable_pushing</code> added and set to <code>true</code></p><p><em>The Stinger now fires a slow, high damage volley, significantly improving its early game performance against airborne fab snipes. The shorter range and slower missiles are offset by a cheaper cost and better mobility. While firing, the Stinger drops to roughly half move speed and can no longer be pushed, meaning it can no longer reliably dodge bombers forever.</em></p><p><strong>Stryker</strong><br><code>move_speed</code> decreased from 15 to 14<br><code>acceleration</code> decreased from 150 to 140<br><code>break</code> decreased from 150 to 140</p><p><em>In the most recent patches Strykers have been overperforming, at times completely taking over the role of Dox. These minor nerfs aim to limit their offensive potential while keeping them a strong anti-raid option.</em></p><p><strong>Spinner</strong><br><code>splash_radius</code> increased from 0.75 to 1.5</p><p><em>Similar to other AA changes, the Spinner will now be slightly more effective against tightly clumped air.</em></p><p><strong>Bluehawk</strong><br><code>rate_of_fire</code> increased from 0.3 to 0.35</p><p><em>Minor buff to increase the overall strength of Bluehawks. We will monitor it closely.</em></p><p><strong>Leveler</strong><br><code>damage</code> decreased from 300 (600) to 250 (500)<br><code>max_health</code> decreased from 1500 to 1300</p><p><em>Levelers have had unreasonably high stats for how long their range is, making them difficult to counter cost effectively. We want to keep their identity as high damage heavy tanks but also to increase their reliance on support units for health padding and destroying structures.</em></p><p><strong>Sheller</strong><br><code>splash_damage</code> decreased from 400 to 300</p><p><em>Minor nerf to the ultra-late game use of Shellers.</em></p><p><strong>Vanguard</strong><br><code>yaw_rate</code> decreased from 360 to 120</p><p><em>Narrow nerf to decrease the effectiveness of Vanguard drops. Vanguards will now struggle more to retarget units such as boombots up-close.</em></p><p><strong>Nyx</strong><br><code>build_metal_cost</code> decreased from 700 to 500</p><h3>Naval</h3><p><strong>Typhoon</strong><br>Squall (Carrier Drone) <code>passive_health_regen</code> decreased from -3 to -5</p><p><em>The lifetime of each drone is decreased from 13.3s to 8s. The Typhoon's sustained DPS will go down, while retaining high burst damage.</em></p><p><strong>Narwhal</strong><br>Surface cannon <code>max_range</code> decreased from 150 to 140</p><p><em>Minor nerf to make Narwhals more vulnerable to Piranhas and Drifters.</em></p><h3>Structures</h3><p><strong>Lob</strong><br><code>max_range</code> increased from 240 to 340<br><code>max_firing_velocity</code> increased from 150 to 185<br><code>firing_standard_deviation</code> decreased from 3.5 to 2.5</p><p><em>We want to give Lobs a bit more personality beyond being a faster Dox factory. With the extra range and tighter accuracy they can now be used as a genuine siege and flanking tool.</em></p><p><strong>Galata Turret</strong><br><code>splash_radius</code> increased from 0.75 to 1.5</p><p><em>Similar to other AA changes, the Galata will now be slightly more effective against tightly clumped air.</em></p><p><strong>Ragnarok</strong><br><code>ammo_capacity</code> increased from 56 to 176<br><code>ammo_per_shot</code> increased from 56 to 176</p><p><em>Increased the charge-up time roughly threefold (from 60s to 180s) to allow other players to try and snipe or escape the Ragnarok.</em></p><h3>Orbital</h3><p><strong>Orbital Launcher</strong><br><code>build_metal_cost</code> increased from 600 to 900</p><p><em>Building an early Orbital Launcher for orbital scouts is now slightly more expensive.</em></p><p><strong>AKRYD</strong><br><code>max_health</code> decreased from 1000 to 600</p><p><em>Long overdue HP nerf to bring AKRYD more in line with other orbital units.</em></p><p><strong>Helios</strong><br><code>wreckage_health_frac</code> increased from 0.0 to 1.0<br><code>physics/radius</code> increased from 10 to 15<br><code>physics/air_friction</code> added and set to 0.25<br><code>wreckage/collision</code> added and set to [\"none\"]<br><code>wreckage/remove_ground_cost_stamp</code> added and set to <code>true</code><br><code>has_death_effects</code> added and set to <code>true</code><br><code>model/animtree</code> changed to <code>titan_orbital_anim_tree.json</code> (death/dead animations added)<br><code>events/died</code> audio_cue and effect_spec cleared (replaced by death weapon)<br><code>death_weapon</code> added (<code>impact_ammo_spec</code>)</p><p><strong>[NEW] Death weapon:</strong><br><code>damage</code> / <code>splash_damage</code>: 5000<br><code>splash_radius</code>: 75<br><code>full_damage_splash_radius</code>: 30<br><code>burn_damage</code>: 200<br><code>burn_radius</code>: 75<br><code>ignore_shields</code>: <code>true</code><br><code>impact_decals</code> added (scorch)<br><code>sim_fire_effect</code> added (ground impact explosion)<br>Does not damage allies; deals no damage to air or orbital units</p><p><em>Experimental change: the Helios titan will now crash into the ground on death, dealing significant damage to anything it hits. This is a drastic change that significantly buffs the performance of Helios as a snipe / anti-ground tool, we will closely monitor its impact on orbital game balance.</em></p><h3>Shield Interactions</h3><p>The following units' anti-ground weapons now have <code>ignore_shields</code> set to <code>true</code>:</p><ul><li>Spark, Boom</li><li>Catapult, Bluehawk, Stingray, Hornet, Kraken</li><li>Lob, Unit Cannon, Anti-Nuke Launcher</li><li>Nuclear Missile Launcher, Manhattan</li><li>Titan death weapons: Zeus, Atlas, Ares, Helios</li></ul><p><em>~ The Community Commanders</em></p>"
            },
            {
                title: "Galactic War Co-op Hotfix 3",
                url: "https://store.steampowered.com/news/app/386070/view/713407148452741417?l=english",
                timestamp: 1784160000,
                content: "<img src=\"coui://ui/main/game/start/img/news_chain_ammo.gif\" style=\"max-width:100%;height:auto;display:block;margin:0 0 0.6em;\"><h2>Galactic War Co-op Hotfix 3</h2><p>Greetings Commanders,</p><p>Alongside the recent Co-op work, we've been chipping away at a batch of long-standing bugs \u2014 and we're opening up four brand new engine mechanics for modders. Here's what's new:</p><h3>Bug Fixes</h3><ul><li><strong>Wreckage targeting</strong> \u2014 units no longer get stuck shooting at wreckage.</li><li><strong>Naval sinking</strong> \u2014 ships now sink gradually to the seafloor instead of snapping to it instantly.<img src=\"coui://ui/main/game/start/img/news_sinking_bugfix.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Transport status bars</strong> \u2014 all transports now display a status bar to indicate how full they are.</li><li><strong>Air transports</strong> \u2014 no longer endlessly chase a moving pickup target.<img src=\"coui://ui/main/game/start/img/news_transport_bugfix.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Orbital transports</strong> \u2014 no longer hop up and down when picking up a moving target. They now descend to the air layer and hold there if the target moves out of load range.</li><li><strong>Beam weapons</strong> \u2014 beams using the <code>enemies</code> collision check now aim at a target's center mass instead of the ground it's standing on.</li></ul><h3>Co-Op Galactic War</h3><ul><li><strong>Inventories stay put</strong> \u2014 clients who leave Co-op to play solo keep the same inventory. If a client becomes the host (and the host becomes a client), both keep the inventories they had.</li><li><strong>Clearer mod-mismatch screen</strong> \u2014 it no longer tells you to install or enable mods when you should be disabling them, it now checks and reports version mismatches, and it states exactly what to do.</li><li><strong>Server browser</strong> \u2014 you can now filter for Galactic War games.</li></ul><h3>New Mechanics</h3><p>We're introducing four new engine mechanics, built to expand the modder's arsenal. You can try them right now by playing <strong>Legion + Sunrise</strong> or <strong>Exiles</strong>.</p><ul><li><strong>Move Speed Modifier</strong> \u2014 weapon/tool use can temporarily increase or decrease a unit's move speed.</li><li><strong>Chaining Ammo</strong> \u2014 projectiles and beams can chain or bounce to nearby targets. A single shot can only hit each target once per chain.</li><li><strong>\"Ghetto\" Gunships</strong> \u2014 a mechanic beloved in other TA-likes: certain units can now fire while being transported.</li><li><strong>Beam/Laser build FX</strong> \u2014 builders can use a laser instead of a particle spray.</li></ul><h3>Known Issues</h3><ul><li>Units can still get stuck shooting at wreckage in one specific sub-case \u2014 a patch is coming in the next hotfix.</li><li>The game can appear to run while the simulation has actually stopped. If this happens, set <strong>Settings \u2192 Server \u2192 Local Server Multi-Threading</strong> to <strong>OFF</strong>.</li></ul><h3>For Modders</h3><p><em>For examples and in-depth explanations of the new mechanics, check the Discord.</em></p><p><strong>Move Speed Modifier</strong></p><ul><li><code>firing_move_speed_multiplier</code> \u2014 move speed while reloading</li><li><code>firing_disable_pushing</code> \u2014 unit can't be pushed while reloading</li><li><code>targeting_move_speed_multiplier</code> \u2014 move speed while a targetable enemy is in range</li><li><code>targeting_disable_pushing</code> \u2014 unit can't be pushed while targeting</li></ul><p><em>firing</em> activates only when the unit shoots and lasts one reload cycle. <em>targeting</em> activates whenever any target is in range, even if it's outside the weapon's yaw/pitch arc.</p><p><strong>Chaining Ammo</strong></p><ul><li><code>ammo_chain_jumps</code> \u2014 how many extra targets the ammo can hit after the first</li><li><code>ammo_chain_range</code> \u2014 how far each jump can reach</li><li><code>ammo_chain_damage</code> \u2014 damage per jump (defaults to normal damage if empty)</li><li><code>ammo_chain_damage_falloff</code> \u2014 per-jump multiplier, e.g. 0.5 to halve damage each jump</li><li><code>ammo_chain_travel</code> \u2014 the projectile physically travels instead of instantly damaging the next target</li></ul><p><strong>\"Ghetto\" Gunships</strong></p><ul><li><code>fire_while_loaded { enabled, unit_types }</code> \u2014 lets a transport allow the listed unit types to fire while loaded</li></ul><p><strong>Misc</strong></p><ul><li>Builders can be set to use a laser instead of a particle spray.</li><li>Mods can now change the visibility of the Delete Tech button more easily.</li></ul><p>Keep on reporting bugs and suggesting improvements! We truly appreciate your feedback \u2014 most of our fixes start off as a report from you in the Discord.</p><p><em>~ The Community Commanders</em></p>"
            },
            {
                title: "Galactic War Co-op Hotfix 2",
                url: "https://store.steampowered.com/news/app/386070/view/672872850646898223?l=english",
                timestamp: 1783416252,
                content: "<img src=\"coui://ui/main/game/start/img/news_transport_banner.png\" style=\"max-width:100%;height:auto;display:block;margin:0 0 0.6em;\"><h2>Galactic War Co-op Hotfix 2</h2><p>We've been hard at work addressing more of your feedback on Co-op Galactic War, along with a couple of long-standing bug fixes. Here's what's new:</p><h3>Co-op Galactic War:</h3><ul><li><strong>Persistent titles & passwords</strong>: Saves now remember the most recent lobby title and password. No more retyping the same details every time you boot up the same campaign!</li><li>Fixed an issue where opening a campaign to Co-op for the first time with separate Tech enabled could wipe the host's inventory.</li><li>Fixed a minor display bug where some Galactic War server beacons showed raw <strong>!LOC:</strong> text as part of the system name.</li></ul><h3>Bug Fixes</h3><ul><li>Resolved a common effect-related crash frequently seen when reconnecting to a modded game.</li><li>Fixed a common issue where players would get stuck on <strong>\"Loading Mods\"</strong> when launching the game.</li></ul><h3>Quality of Life</h3><ul><li><strong>Persistent wreckage</strong>: Once spotted, wreckage now stays visible in the fog of war instead of vanishing when you lose line of sight.</li></ul><h3>For Modders</h3><ul><li><strong>Multi-bone transporters</strong>: Transporters can now define an array of attachment bones. If a transport carries multiple units, each unit can be attached to its own unique bone instead of all hooking onto the same one.</li><li>You can now specify a default title for Galactic War campaigns instead of \"GW Co-op Campaign\": When touching the gw_play scene, mods can make use of <em>setDefaultGwCoopLobbyTitle(string)</em>.</li></ul><h3>Known Issues</h3><ul><li>The Friends system is offline while we build a replacement \u2014 stay tuned!</li><li>The \"comm bug\": commanders occasionally spawn without vision of any units, including your own commander.</li><li>PA Chat is near capacity and can be unreliable right now.</li><li>The build bar can appear in the wrong place, or not at all, when selecting units \u2014 a fix is planned for the next release.</li><li>The UI can occasionally lag or hang.</li><li>The game can appear to run while the simulation has actually stopped. If this happens, set <strong>Settings \u2192 Server \u2192 Local Server Multi-Threading</strong> to <strong>OFF</strong>.</li></ul><h3>Co-Op GW Known Issues</h3><ul><li>The client and server galactic map can briefly fall out of sync \u2014 this is purely visual.</li><li>Clients sometimes fail to automatically rejoin a Galactic War session when continuing the war. Work is ongoing.</li></ul><h3>OS-Specific Issues</h3><ul><li><strong>Linux:</strong> occasional 'cilantro' error code on the native port.</li><li><strong>Windows:</strong> Smart App Control can block the server executable \u2014 disable it, or add your PA install folder to Windows Defender's exclusions, to work around it.</li></ul><p>Keep on reporting bugs and suggesting improvements! We truly appreciate your feedback, as most of our fixes start off as a report from you in the Discord.</p><p><em>~ The Community Commanders</em></p>"
            },
            {
                title: "GW Co-op - Hotfix & Lobby Update",
                url: "https://store.steampowered.com/news/app/386070/view/672872850646896452?l=english",
                timestamp: 1782999888,
                content: "<h2>GW Co-op - Hotfix & Lobby Update</h2><p><strong>Greetings Commanders!</strong></p><p>Thank you for the incredible response to the Galactic War Co-op launch. You jumped into the fight together in numbers we didn't expect, (and frankly struggled to handle!) and you sent us a mountain of feedback, logs, and bug reports along the way. This hotfix addresses some of the more urgent ones and brings some brand new QoL improvements to the multiplayer lobby experience plus a number of Co-op improvements.</p><p><strong>A quick note on UI lag:</strong> we're aware that some players have been running into UI lag, and we're actively looking into it. The causes can vary from system to system, but some players have reported relief by <strong>turning off multithreading</strong> or <strong>running the game with hardware acceleration disabled</strong>. Hop into the official Discord for updates and per-system support \u2014 we're on it.</p><hr><h2>A better lobby</h2><p>We've added three new lobby tools to make setting up a game less of a chore:</p><ul><li><strong>Auto-start</strong> \u2014 kick off the match automatically once everyone's ready.<img src=\"coui://ui/main/game/start/img/news_auto_start.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Ping AFK</strong> \u2014 send a sound alert and taskbar notification to <em>only</em> the players who've wandered off, instead of blasting the whole lobby.<img src=\"coui://ui/main/game/start/img/news_ping_afk.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li><li><strong>Make Host</strong> \u2014 hand host privileges over to another player without leaving the lobby.<img src=\"coui://ui/main/game/start/img/news_make_host.png\" style=\"max-width:100%;height:auto;display:block;margin:0.5em auto 0.2em;\"></li></ul><p>We've also reworked the <strong>unready rules</strong> so the lobby stops resetting after every change. From now on:</p><ul><li>Most actions that used to unready <em>everyone</em> \u2014 like adding or removing slots and teams \u2014 no longer do.</li><li>Moving or swapping players only unreadies the players involved.</li><li>Swapping the system won't unready anyone.</li><li>Changing game rules or eco modifiers still unreadies everyone, since those affect the whole match.</li></ul><p>Finally, we've renamed the <strong>Quick Host</strong> drop-down button to <strong>Skirmish</strong> to make it clearer what it does.</p><hr><h2>Galactic War Co-op \u2014 fixes & polish</h2><p><strong>Fixes</strong></p><ul><li>Fixed a race condition that could corrupt inventory data, leaving players with empty inventories the first time they opened a campaign to Co-op.</li><li>All empty slots must now be filled or removed before a battle can be launched from the galactic map. This closes a rare window where a player could join <em>after</em> the battle had already started loading.</li></ul><p><strong>Quality of life</strong></p><ul><li><strong>Continue War</strong> now reopens as many slots as were open when you started the battle.</li><li>Co-op players can now see the <strong>Continue War</strong> button \u2014 clicking it shows \"Awaiting host\" so everyone understands the flow instead of wondering why nothing's happening.</li><li>Co-op players are no longer treated as subcommanders for defeat detection. Unless Sudden Death is on, the host dying will no longer wipe out the whole team.</li><li>The <strong>Dismiss Tech</strong> and tech-choice rows are back for Co-op players on shared tech \u2014 on the Co-op side they now read \"Host Choosing Tech\" so it's obvious why the buttons aren't available.</li><li>Removed the misleading friends-visibility option, since the friend list is currently non-functional.</li></ul><hr><h2>For the modders</h2><ul><li><strong>Mods in Co-op</strong> \u2014 we've added the infrastructure to support mods in Co-op. Galactic War mods now have a mechanism to synchronize any game-state changes to every connected client.</li><li>The mod-mismatch warning screen now reads the new <strong>galacticWarMod: true</strong> field from your <em>modinfo.json</em>. Players can no longer bypass the mismatch screen when a mismatch is detected \u2014 everyone plays on the same page.</li><li>The server beacon now reports active Galactic War mods, the same way it reports server mods.</li></ul><hr><h3>Thank you</h3><p>Every fix in this list started as a bug report, a log file, or a \"hey, this feels off\" in the Discord. Keep it coming \u2014 Co-op and PA as a whole are only going to get better from here. Stay tuned for some exciting intel soon\u2026</p><p><em>\u2014 The Community Commanders</em></p>"
            },
            {
                title: "Galactic War Co-op is here!",
                url: "https://store.steampowered.com/news/app/386070/view/672872850646892929",
                timestamp: 1782340504,
                content: "<img src=\"https://clan.steamstatic.com/images/9833776/cd2d49065a2df95a79de845bb70937d753334682.png\" style=\"max-width:100%;height:auto;display:block;margin:0 0 0.6em;\"><h2>Greetings Commanders!</h2><p>This is a big one. Galactic War \u2014 the roguelike campaign at the heart of Titans \u2014 has been a single-player experience since day one. Today that changes. You can now take on the galaxy <strong>together</strong>, with up to <strong>12 players*</strong> sharing a single campaign from the first landing to the final boss.</p><p>This update has been a long time coming, and one the community has asked for again and again. Thank you for sticking with us and for keeping Galactic War alive all these years. We can't wait to see your Omega battleships tear across the stars.</p><h2>One galaxy, one team</h2><ul><li><strong>Up to 12 players*</strong> in a single shared campaign.</li><li><strong>One shared galactic map</strong> \u2014 explore the same procedurally-generated galaxy together, with shared progression across every star system.</li><li><strong>Shared win/loss conditions</strong> \u2014 you take down the faction bosses as a team, and you live or die as a team.</li></ul><p><em>*player cap can be increased even further with the launch command <code>--local-server-max-players=64</code></em></p><h2>Play it your way</h2><p>Co-op ships with two control modes so you can run the campaign however your group likes:</p><ul><li><strong>Shared Control</strong> (default) \u2014 everyone commands the same army together. Perfect for coordinated, all-hands teamplay. As long as at least one Commander lives, all of you can control the battlefield.</li><li><strong>Separate Armies</strong> \u2014 each player fields their own allied army with its own color. Fight side by side, but command your own forces. If the host dies, everyone dies. If anyone else dies, only they lose while the fight continues.</li></ul><h2>Loadouts & tech, together or separate</h2><ul><li>Turn on <strong>Per-Player Tech</strong> for individual tech-card inventories: <strong>every player picks their own Commander, starting loadout, and tech cards</strong>.</li><li>Want everyone to run the same build? Leave it off and <strong>share a single tech inventory and loadout</strong> across the whole team.</li></ul><h2>The galaxy fights back even harder</h2><p>The enemy doesn't just sit there while you bring friends. The AI scales to match your team:</p><ul><li><strong>+20% AI economy per extra player</strong>, so a bigger team means a tougher fight.</li><li><strong>More enemy Commanders</strong> in each system to match the new players.</li><li>Running Per-Player Tech? Enemy scaling ramps up further to keep the challenge honest.</li></ul><p>Want to add friends without cranking the difficulty? Enable <strong>\"Allow extra players later\"</strong> to let people drop in without affecting the campaign's scaling.</p><h2>Drop in, drop out, keep going</h2><ul><li><strong>Reconnect support</strong> \u2014 got knocked offline? Jump back into the active campaign and pick up where you left off.</li><li><strong>Campaign persistence</strong> \u2014 your progress saves automatically and stays in sync across the whole team. Any player can become the host and resume with the same team, or a completely different one, all without losing progress!</li></ul><p><img src=\"https://clan.steamstatic.com/images/9833776/b48dcf06d044d365eb74485c70cba67b345b1ad1.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.6em auto;\"></p><h2>How to start</h2><ul><li>Head into Galactic War and create a <strong>new campaign or load an old save</strong>.</li><li>Set your player count, choose your control mode, and toggle Per-Player Tech and extra-player options to taste.</li><li><strong>Host:</strong> use the <strong>Call for Reinforcements</strong> button on the galactic map to open the lobby.</li><li><strong>Friends:</strong> join via the server browser, pick your Commanders, and drop onto the first world together.</li></ul><p><img src=\"https://clan.steamstatic.com/images/9833776/533c830d309265c8444d0445be4dfc71c847c796.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.6em auto;\"></p><h2>Your favorite mods, fully supported</h2><p>Co-op isn't just for the base campaign. Community favorites like <strong>Bigger Galactic War</strong> and <strong>Galactic War Overhaul</strong> are supported.</p><p><em>Note: all players need to have the same Galactic War mods to play together.</em></p><p><strong>Modders</strong>: add <code><em>\"galacticWarMod\": true</em></code> to modinfo.json to mark your mod as a Galactic War mod.</p><h2>Linux support marches on</h2><p>Additionally, we continue work on improving Linux support. We're very happy to announce that a significant number of native Linux distros can now once again run the game. While there are still some issues to iron out, we're grateful to the incredible Linux community for providing testing, logs, and an incredible amount of feedback. Without you, we could not have made it this far.</p><h2>Thank you</h2><p>The Community Commanders team has expanded significantly since our last Dev Diary, and we are genuinely overwhelmed by all of the support and enthusiasm for the game's future. Huge thanks to all of the volunteers who helped make this a reality. We really hope we can do justice by this incredible game and its even more incredible community. Special shoutout to the Community Commander <strong>Diruslupus</strong>, who headed this project. He built an ancient mod idea into a fully fledged feature, pouring countless hours into making sure every off-the-cuff remark became an actual feature.</p><p>This is by no means the end of our plans. We have a series of major updates in the works, including some major improvements to the system editor. Stay tuned, something dark lurks amongst the stars\u2026\n\n<img src=\"https://clan.steamstatic.com/images/9833776/76d1bdaa5b5e40c9c58ff52ec79b5ff80951b24f.gif\" style=\"max-width:100%;height:auto;display:block;margin:0.6em auto;\"></p>"
            }
        ];
        // ===== END FEATURED NEWS =====

        self.fetchNews = function()
        {
            $.ajax({
                type: "GET",
                url:  "https://storage.googleapis.com/public_pa_update_bucket/pa_update",
                contentType: "application/json",
                success: function (data, textStatus)
                {
                    // Prepend the local featured post; drop any remote duplicate by url.
                    var featuredUrls = self.FEATURED_NEWS.map(function (f) { return f.url; });
                    data = self.FEATURED_NEWS.concat((data && _.isArray(data)) ? data.filter(function (d) { return !d.url || featuredUrls.indexOf(d.url) < 0; }) : []);
                    if (data && _.isArray(data) && data.length)
                    {
                        // Populate the full article list
                        var items = data.map(function (news) {
                            var ts = news.timestamp;
                            if (ts && ts < 1e12) ts *= 1000;
                            var tmp = document.createElement('div');
                            tmp.innerHTML = news.content || '';
                            var snippetText = (tmp.textContent || tmp.innerText || '').trim().replace(/\s+/g, ' ');
                            return {
                                title: news.title || '',
                                url: news.url || '',
                                date: new Date(ts).toDateString(),
                                contentHtml: news.content || '',
                                snippet: snippetText.length > 220 ? snippetText.slice(0, 220) + '…' : snippetText
                            };
                        });
                        self.newsItems(items);

                        // Keep legacy single-item observables for backward compat
                        var news = data[0];

                        if (news)
                        {
                            self.newsTitle(news.title);
                            self.newsUrl(news.url);
                            self.newsAuthor('PA');

                            var ts = news.timestamp;
                            if (ts && ts < 1e12) ts *= 1000;
                            self.newsDate(new Date(ts).toDateString());
                        }
                    }
                    self.newsReady(true);
                },
                error: function ()
                {
                    console.error('fetchNews failed');
                    self.newsReady(true);
                }
            });
        }

        self.fetchPatchNews = self.fetchNews;

        // ----- Announcements / Events panel (right side) — remotely-driven, no client patch -----
        // NOTE: the stock VM already owns self.events / self.fetchEvents (the in-game event
        // system), so this panel uses an "announcement" namespace to avoid clobbering it.
        // Data is a JSON array fetched from the same GCS bucket as the news (see fetchNews).
        // Editing that object updates the in-game panel for everyone. Schema per item:
        //   { enabled, title, subtitle, description, image (url),
        //     startTime, endTime (ISO-UTC), priority,
        //     buttons: [ { label, url, color?, background? } ],
        //     // layout (all optional): imagePosition 'top'|'left'|'none', align 'left'|'center',
        //     //                        compact (bool), showCountdown (bool, default true)
        //     align, imagePosition, compact, showCountdown,
        //     // colours (optional hex/rgba; omit any to keep the theme default):
        //     colors: { background, title, subtitle, text, countdown, accent, button, buttonBackground } }
        self.ANNOUNCEMENTS_URL = 'https://storage.googleapis.com/public_pa_update_bucket/pa_events';

        // ===== PLACEHOLDER START - delete this block once pa_events is live in the bucket.
        // Uses the current event (Factions 2v2 tournament) so the panel has content to show.
        self.PLACEHOLDER_ANNOUNCEMENTS = [
            {
                enabled: true,
                title: 'Lemon\'s 2v2 Summer tourney',
                subtitle: 'Machina and Legion factions',
                description: 'Join the upcoming 2v2 tournament - all skill levels welcome. Sign up and join the Discord to get involved!',
                image: 'coui://ui/main/game/start/img/event_placeholder.jpg',
                startTime: '2026-07-04T14:00:00Z', // 4 Jul 2026, 17:00 Sofia time (EEST, UTC+3)
                endTime: '2026-07-04T21:00:00Z',   // ~midnight Sofia; adjust as needed
                buttons: [
                    { label: 'Sign Up', url: 'https://discord.gg/dVFsFwcj5a' },
                    { label: 'Watch', url: 'https://www.youtube.com/@ZamokZamok235' }
                ],
                priority: 100
            }
        ];
        // ===== PLACEHOLDER END

        self.announcements = ko.observableArray([]);
        self.hasAnnouncements = ko.computed(function () { return self.announcements().length > 0; });

        self.openAnnouncementLink = function (btn) {
            if (btn && btn.url)
                engine.call('web.launchPage', btn.url);
            return false;
        };

        self.announcementCountdown = function (startMs) {
            var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
            var diff = startMs - Date.now();
            if (!startMs || diff <= 0)
                return null; // event has started / has no start time -> no countdown
            return [
                pad(Math.floor(diff / 86400000)),
                pad(Math.floor((diff % 86400000) / 3600000)),
                pad(Math.floor((diff % 3600000) / 60000)),
                pad(Math.floor((diff % 60000) / 1000))
            ];
        };

        self.buildAnnouncement = function (raw) {
            var startMs = raw.startTime ? new Date(raw.startTime).getTime() : 0;
            var c = raw.colors || {};
            var buttons = (_.isArray(raw.buttons) ? raw.buttons : []).map(function (b) {
                b = b || {};
                return {
                    label: b.label || '',
                    url: b.url || '',
                    // per-button colour, falling back to event-level button colours, then CSS
                    color: b.color || c.button || '',
                    background: b.background || c.buttonBackground || ''
                };
            });
            return {
                title: raw.title || '',
                subtitle: raw.subtitle || '',
                description: raw.description || '',
                image: raw.image || '',
                buttons: buttons,
                startMs: startMs,
                countdown: ko.observable(self.announcementCountdown(startMs)),
                // ----- source-controlled colours ('' => fall back to the stylesheet) -----
                bgColor: c.background || '',
                titleColor: c.title || '',
                subtitleColor: c.subtitle || '',
                textColor: c.text || '',
                countdownColor: c.countdown || c.accent || '',
                // ----- source-controlled layout -----
                align: raw.align || '',                                   // '', 'left', 'center'
                imagePosition: raw.imagePosition || 'top',                // 'top', 'left', 'none'
                showImage: !!raw.image && raw.imagePosition !== 'none',
                showCountdown: raw.showCountdown !== false,               // default true
                compact: !!raw.compact
            };
        };

        self.applyAnnouncements = function (data) {
            if (!_.isArray(data))
                return;
            var now = Date.now();
            var active = _.filter(data, function (e) {
                if (!e || e.enabled === false) return false;
                if (e.endTime && new Date(e.endTime).getTime() < now) return false;
                return true;
            });
            active.sort(function (a, b) {
                var pa = a.priority || 0, pb = b.priority || 0;
                if (pa !== pb) return pb - pa;                                   // higher priority first
                var sa = a.startTime ? new Date(a.startTime).getTime() : 0;
                var sb = b.startTime ? new Date(b.startTime).getTime() : 0;
                return sa - sb;                                                  // soonest first
            });
            self.announcements(active.map(function (raw) { return self.buildAnnouncement(raw); }));
        };

        self.refreshAnnouncementCountdowns = function () {
            var list = self.announcements();
            for (var i = 0; i < list.length; i++)
                if (list[i].startMs)
                    list[i].countdown(self.announcementCountdown(list[i].startMs));
        };

        self.fetchAnnouncements = function () {
            $.ajax({
                type: 'GET',
                url: self.ANNOUNCEMENTS_URL,
                contentType: 'application/json',
                success: function (data) {
                    try { localStorage.setItem('pa_announcements_cache', JSON.stringify(data)); } catch (e) {}
                    self.applyAnnouncements(data);
                },
                error: function () {
                    console.error('fetchAnnouncements failed');
                    // Fall back to the last good payload; otherwise keep the placeholder.
                    try {
                        var cached = localStorage.getItem('pa_announcements_cache');
                        if (cached) self.applyAnnouncements(JSON.parse(cached));
                    } catch (e) {}
                }
            });
        };

        self.miniboardPlayers = ko.observableArray([]);

        self.leaderboardReady = ko.observable(false);

        self.fetchMiniboard = function()
        {
            LeaderboardUtility.fetchLeagueInfo(1, MatchmakingUtility.getMatchmakingType()).done(function(numberOfPlayersWithRank, players)
            {
                // var players = players.splice(0, 10);
                self.miniboardPlayers(players);
            }).fail(function(textStatus, errorThrown)
            {
                self.miniboardPlayers([]);
            }).always(function() {

                self.leaderboardReady(true);
            });
        };

        self.showYoutubeVideo = ko.observable(false);

        self.modalBack = function () {
            api.Panel.message(api.Panel.parentId, "finish_video");
        }

        self.playIntroVideo = function () {
            engine.call('audio.pauseMusic', true);
            api.Panel.message(api.Panel.parentId, 'play_intro');
        };

        self.openTitansUpsellPage = function ()
        {
            if (self.allowMicroTransactions())
                self.navToArmory();
            else
                engine.call('web.launchPage', 'https://store.steampowered.com/app/386070');
        };

        self.localServerSetting = ko.observable().extend({ setting: { 'group': 'server', 'key': 'local' } });
        self.localServerDisabledInSettings = ko.pureComputed(function () {
            return self.localServerSetting() === 'OFF';
        });

        self.showOfflineWarning = ko.pureComputed(function() {
            /* Don't show it before we have gotten initialized. */
            if (!self.readyToLogin())
                return false;
            /* Don't show it while we're logging in. */
            if (self.showConnecting())
                return false;

            /* If we're logged on to Ubernet, then we are able to play. */
            if (self.allowUbernetActions())
                return false;

            /* Otherwise, if we can use the offline server, then we are able to play. */
            return !self.useLocalServer();
        });

        self.squelchTitansUpsellPage = ko.observable(false).extend({ local: 'squelch_titans_upsell' });

        self.showBuyTitans = ko.computed(function ()
        {
            // if (!self.allowMicroTransactions())
            //     return false;

            // if (self.squelchTitansUpsellPage())
            //     return false;

            return !api.content.ownsTitans() && !api.steam.accountOwnsTitans();
        });

        self.launchTitansAndExit = function()
        {
            api.steam.launchContent('PAExpansion1').then(function()
            {
                engine.call('exit');
            });
        };

        self.physicalCores = ko.observable(0).extend({ session: 'physical_cores' });
        self.physicalMemory = ko.observable(0).extend({ session: 'physical_memory' });

        self.noMods = ko.observable(false).extend({ session: 'nomods' });

        self.setup = function ()
        {
            // Default the left panel to News with the latest post expanded on launch.
            self.communityTabGroup('news');
            self.newsExpanded(true);

            var initialContent = api.content.active();

            var lastActiveContent = ko.observable().extend({ session: 'last_active_content'});

            api.content.active.subscribe(function(newContent)
            {
                lastActiveContent(newContent);
                if (newContent !== initialContent)
                    api.game.debug.reloadScene(api.Panel.pageId);
            });

            if (lastActiveContent() != api.content.active())
            {
                lastActiveContent(api.content.active());
                $('#logo-background').css('background-image', $('#logo-background').css('background-image'));
            }

            self.isLocalGame(false);

            api.file.unmountAllMemoryFiles();
            api.game.setUnitSpecTag('');
            engine.call('reset_game_state');

            engine.call("audio.setVideoVolumeScale", 0.5);

            api.ar_system.changeSkyBoxSpec(api.settings.getSynchronous('graphics', 'skybox'));

            var needsLogin = !self.signedInToUbernet() && (self.hasCmdLineTicket() || self.useSteam());
            if (!self.hasSetupInfo() || needsLogin)
            {
                api.game.getSetupInfo().then(function (payload)
                {
                    self.setupInfo(payload);
                    self.hasSetupInfo(true);
                    self.physicalCores(payload.cores);
                    self.physicalMemory(payload.memory);
                    self.noMods(!!payload.nomods);
                    self.uiOptions(parseUIOptions(payload.ui_options));
                    self.buildVersion(payload.version);
                    self.buildVersionLocal(payload.version);
                    self.os(payload.os);
                    self.graphicsVendor(payload.graphics_vendor);
                    self.useUbernetdev(payload.use_ubernetdev);
                    self.localServerAvailable(payload.local_server_available);
                    self.localServerRecommended(payload.local_server_recommended);

                    self.hasCmdLineTicket(payload.has_cmdline_ticket);
                    api.steam.hasClient(!!payload.has_steam);
                    self.isSteamClientOnline(!!payload.steam_online);

                    self.allowMicroTransactions(!!payload.allow_micro_transactions);
                    self.microTransactionsAvailable(!!payload.micro_transactions_available);

                    self.signedInToUbernet(false);

                    if (self.hasCmdLineTicket() || self.useSteam())
                        self.ubernetLoginIn();
                    self.mode(1);

                    api.settings.load(true /* force */, false /* local */).then(function () {
                        api.settings.apply(['graphics', 'audio', 'camera', 'ui', 'server']);
                        UIMediaUtility.startMusic();
                    });

                    if (payload.username)
                        self.uberName(payload.username);

                    self.readyToLogin(true);

                    self.maybeShowCrashDialog();
                });
                engine.call('request_display_mode');
            }
            else
            {
                UIMediaUtility.startMusic();

                self.readyToLogin(true);
                self.maybeShowCrashDialog();
            }

            $("#signin, #reconnect, #abandon").button();

            self.lastSceneUrl('coui://ui/main/game/start/start.html');

            self.fetchStableBuild();
            self.fetchNews();
            self.fetchLiveStreams();
            self.fetchMiniboard();
            self.fetchCommunityVideos();

            self.applyAnnouncements(self.PLACEHOLDER_ANNOUNCEMENTS); // PLACEHOLDER - remove with the block above; a successful fetchAnnouncements() overrides it
            self.fetchAnnouncements();
            self.announcementCountdownTimer = setInterval(self.refreshAnnouncementCountdowns, 1000);

            self.stableBuildTimer = setInterval(self.fetchStableBuild, 60000);
            self.regionsTimer = setInterval(self.requestRegions, 60000);
            self.liveStreamsTimer = setInterval(self.fetchLiveStreams, 60000);
            self.miniboardTimer = setInterval(self.fetchMiniboard, 60000);

            api.Panel.message('uberbar', 'lobby_info' /*, undefined */);
            api.Panel.message('uberbar', 'lobby_status', '');
            api.Panel.message('uberbar', 'visible', { value: true });

            if (!!$.url().param('startMatchMaking'))
                self.startMatchMaking({ skip_existing_game_check: true });

            if (DEV_MODE)
            {
                api.Panel.message(gPanelParentId, 'hide_splash', true);
            }
            else
            {
                var pageIsReady = ko.pureComputed(function () {
                    var bind = [self.newsReady(),
                                self.leaderboardReady(),
                                self.liveStreamsReady()];

                    var progress = _.size(_.compact(bind));
                    return progress === _.size(bind);
                });
                var pageIsReadyRule = ko.computed(function () {
                    if (pageIsReady())
                    {
                        _.delay(function() {
                            api.Panel.message(gPanelParentId, 'hide_splash', true);
                        }, SPLASH_DELAY_SECONDS * 1000);
                    }
                });
            }
        };

        self.customServersUrl = ko.observable().extend({session: 'custom_servers_url'});
        self.customServersRefresh = ko.observable().extend({session: 'custom_servers_refresh'});
        self.customServersRetry = ko.observable().extend( {session: 'custom_servers_retry'});

        $.getJSON('http://54.162.73.167/api/config').done(function(data) {
            self.customServersUrl(data.url);
            self.customServersRefresh(data.refresh || 5000);
            self.customServersRetry(data.retry || 30000);
        });

        self.reconnectToGameInfo = ko.observable().extend({ local: 'reconnect_to_game_info' });

        self.reconnectToGameInfoMaxAge = ko.observable( 5 * 60 * 1000 );

        self.canDirectReconnect = ko.computed( function() {
            var reconnectToGameInfo = self.reconnectToGameInfo();

            if ( !reconnectToGameInfo ) {
                return false;
            }

            var allowUbernetActions = self.allowUbernetActions();
            var serverType = reconnectToGameInfo.type;
            var serverSetup = reconnectToGameInfo.setup;
            var gameType = reconnectToGameInfo.game;

            if (gameType == 'Galactic War' || serverSetup == 'replay' || serverSetup == 'loadsave') {
                return false;
            }

// must be logged in for ranked and uber servers

            if ( !allowUbernetActions && ( serverType == 'uber' )) {
                return false;
            }

            var uberId = reconnectToGameInfo.uberId;

// must be same user

            if ( uberId && self.uberId() != uberId ) {
                return false;
            }

            var timestamp = reconnectToGameInfo.timestamp;

// ignore and reset if older than reconnectToGameInfoMaxAge
            if ( timestamp && timestamp < ( Date.now() - self.reconnectToGameInfoMaxAge() ) ) {
                self.reconnectToGameInfo(undefined);
                return false;
            }

            setTimeout( function() { self.reconnectToGameInfo.valueHasMutated() }, 5000 );

            return true;
        });

        self.directReconnect = function() {
console.log(JSON.stringify(self.reconnectToGameInfo()));

            if ( !self.canDirectReconnect() ) {
                return;
            }

            var reconnectToGameInfo = self.reconnectToGameInfo();

            self.lobbyId( reconnectToGameInfo.lobby_id );
            self.uuid( reconnectToGameInfo.uuid );
            self.reconnectContent( reconnectToGameInfo.content );
            self.serverType( reconnectToGameInfo.type );

            self.gameHostname( reconnectToGameInfo.game_hostname );
            self.gamePort( reconnectToGameInfo.game_port );

            var gameSteamId = ko.observable().extend({ session: 'game_steam_id' });
            gameSteamId( reconnectToGameInfo.steam_id || '' );

            self.gameModIdentifiers( reconnectToGameInfo.mods );

            self.privateGamePassword( reconnectToGameInfo.password );

            var params = {
                content: self.reconnectContent(),
            };
            window.location.href = 'coui://ui/main/game/connect_to_game/connect_to_game.html?' + $.param(params);
        };

        self.promotions = {};

        self.events = ko.observable({}).extend({session: 'event_data'});

        self.fetchEvents = function()
        {
            $.getJSON('https://services.planetaryannihilation.net/messages/', function(data)
            {
                if (!_.isArray(data))
                    return;

                _.forEach(data, function(event)
                {
                    if (_.isString(event.start))
                        event.start = new Date(event.start).getTime();

                    if (_.isString(event.finish))
                        event.finish = new Date(event.finish).getTime();
                })

                self.events(data);
            });
        }

        self.fetchEventsTimer = setInterval( self.fetchEvents, 60 * 1000 );

        self.fetchEvents();

        self.activeEvents = ko.observableArray([]);

        self.updateActiveEvents = function()
        {
            var events = self.events() || [];

            var messages = [];

            var titans = api.content.ownsTitans();

            _.forEach(events, function(event, key)
            {
                // apply any classic overrides

                if ( ! titans && event.classic )
                    event = _.assign( {}, event, event.classic );

                var from = event.from;
                var showStart = event.showStart;

                var start = event.start;
                var finish = event.finish;

                var show = titans ? event.showTitans : event.showClassic;

                var now = Date.now();

                var activeStart = start - event.startingSeconds * 1000;

                var done = ! show || (finish && now > finish);

                var earlyExit = done || ( from && now < from ) || ( ! showStart && now < activeStart );

                if ( earlyExit )
                    return;

                var delta = false;
                var status = false;
                var timer = false;

                var link = event.link;

                var active = now >= activeStart;

                if (active)
                {
                    if (event.active)
                        event = _.assign( {}, event, event.active );

                    if (event.showLive && event.stream)
                    {
                        if (now < start)
                            delta = start - now;

                        if (event.stream)
                            link = event.stream;

                        status = loc('LIVE ');
                    }
                    else if (event.showEnd && finish)
                    {
                        delta = finish - now;
                        status = loc('!LOC:ending in') + ' ';
                    }
                }
                else
                {
                    delta = start - now;
                    status = loc('!LOC:starting in') + ' ';
                }

                var text = loc(event.text);
                var icon = event.icon;
                var streamIcon = event.streamIcon;
                var stream = event.stream;
                var streamTooltip = loc(event.streamTooltip) || '';

                if (delta)
                {
                    var seconds = delta / 1000;

                    var days = Math.floor( seconds / 86400 );

                    var hours = Math.floor( seconds / 3600 );

                    if ( hours < 10 )
                        hours = '0' + hours;

                    var minutes = Math.floor( seconds / 60 % 60 );

                    if ( minutes < 10 )
                        minutes = '0' + minutes;

                    var seconds = Math.floor( seconds % 60 );

                    if ( seconds < 10 )
                        seconds = '0' + seconds;

                    timer  = days > 1 ? days + ' ' + loc('!LOC:days') : ( hours > 0 ? hours + ':' : '') + minutes + ':' + seconds;
                }

                var message =
                {
                    text: text,
                    link: link,
                    status: status,
                    timer: timer,
                    icon: icon,
                    streamIcon: streamIcon,
                    stream: stream,
                    streamTooltip: streamTooltip
                }

                messages.push(message);
            });

            self.activeEvents(messages);
        }

        self.updateActiveEventsTimer = setInterval( self.updateActiveEvents, 1000 );

        self.updateActiveEvents();

        self.eventClicked = function(data, event)
        {
            var link = data.link;

            if ( link )
                engine.call( 'web.launchPage', link );
        }

        self.eventStreamClicked = function(data)
        {
            var link = data.stream;

            if ( link )
                engine.call( 'web.launchPage', link );
        }
    }

    model = new LoginViewModel();

    handlers = {};

    handlers.display_mode = function (payload) {

        switch (payload.mode) {
            case 'FULLSCREEN': model.displayMode('FULLSCREEN');
            case 'WINDOWED': model.displayMode('WINDOWED');
            default: model.displayMode('WINDOWED');
        }
    }

    handlers.display_name = function (payload) {
        if (payload.display_name)
            model.displayName(payload.display_name);
    }

    handlers.video_complete = function () {
        model.introVideoComplete();
    }

    handlers.gog_auth_complete = function (payload) {
        console.log('gog_auth_complete');
        console.log(payload);

        model.gogId(payload.gog_id);
        model.gogPersonaName(payload.persona_name);
        model.accountCreationPopup.username(model.gogPersonaName());

        if (!model.hasEverSignedIn())
            model.openAccountCreationPopup();
    }

    //initalize dialogs
    $(".div_credits_dialog").dialog({
        width: '100%',
        height: '100%',
        modal: true,
        autoOpen: false,
        dialogClass: 'credits_wrapper'
    });

    $(".div_kickstarter_dialog").dialog({
        width: '100%',
        height: '100%',
        modal: true,
        autoOpen: false,
        dialogClass: 'credits_wrapper'
    });


    var CmdButtons = {};
    CmdButtons[loc("!LOC:OK")] = function () {
        $(this).dialog("close");
        model.showError(false);
        model.mode(1);
    };
    $("#error").dialog({
        dialogClass: "signin_notification",
        draggable: false,
        resizable: false,
        width: 600,
        modal: true,
        autoOpen: false,
        buttons: CmdButtons
    });

    $("#connecting").dialog({
        dialogClass: "signin_notification",
        draggable: false,
        resizable: false,
        height: 100,
        width: 500,
        modal: true,
        autoOpen: false,
        buttons: {}
    });

    CmdButtons = {};
    CmdButtons[loc("!LOC:RECONNECT")] = function () {
        $(this).dialog("close");
        console.log("reconnect");
        model.rejoinGame();
    };
    CmdButtons[loc("!LOC:ABANDON")] = function () {
        console.log("abandon");
        model.abandon();
        model.showReconnect(false);
        $(this).dialog("close");
    };
    $("#reconnectDlg").dialog({
        dialogClass: "no-close",
        draggable: false,
        resizable: false,
        width: 600,
        modal: true,
        autoOpen: false,
        complete: function (data, textStatus) {
            model.showReconnect(false);
        },
        buttons: CmdButtons
    });

    CmdButtons = {};
    CmdButtons[loc("!LOC:EXIT")] = function () {
        model.exit();
    },
    CmdButtons[loc("!LOC:LATER")] = function () {
        $(this).dialog("close");
        model.showNewBuild(false);
    }
    $(".div_build_number_dialog").dialog({
        dialogClass: "no-close",
        draggable: false,
        resizable: false,
        height: 400,
        width: 600,
        modal: true,
        autoOpen: false,
        closeOnEscape: false,
        buttons: CmdButtons
    });

    CmdButtons = {};
    CmdButtons[loc("!LOC:OK")] = function () {
        $(this).dialog("close");
        model.finishRegionSetup();
    }
    $("#regionDlg").dialog({
        dialogClass: "no-close",
        draggable: false,
        resizable: false,
        height: 450,
        width: 550,
        modal: true,
        autoOpen: false,
        closeOnEscape: false,
        buttons: CmdButtons
    });

    if ( window.CommunityMods ) {
        try {
            CommunityMods();
        } catch ( e ) {
            console.error( e );
        }
    }

    loadSceneMods('start');

    // setup send/recv messages and signals
    app.registerWithCoherent(model, handlers);

    // Activates knockout.js
    ko.applyBindings(model);

    model.setup();
});
