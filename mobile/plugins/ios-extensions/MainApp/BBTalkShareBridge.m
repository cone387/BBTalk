#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(BBTalkShareBridge, NSObject)

RCT_EXTERN_METHOD(consumePendingShare:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
