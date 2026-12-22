#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_REMAP_MODULE(HomeWidget, HomeWidgetModule, NSObject)

RCT_EXTERN_METHOD(writeWidgetData:(NSString *)json
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(readWidgetData:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

RCT_EXTERN_METHOD(reloadWidget:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
