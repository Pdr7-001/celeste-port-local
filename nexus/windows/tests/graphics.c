#define COBJMACROS
#include <windows.h>
#include <d3d11.h>
#include <dxgi.h>
#include <stdio.h>
int main(void) {
 WNDCLASSW wc={0};wc.lpfnWndProc=DefWindowProcW;wc.hInstance=GetModuleHandleW(NULL);wc.lpszClassName=L"NexusGraphics";
 if(!RegisterClassW(&wc))return 10;
 HWND hwnd=CreateWindowW(wc.lpszClassName,L"Nexus D3D11 smoke test",WS_OVERLAPPEDWINDOW|WS_VISIBLE,0,0,640,480,NULL,NULL,wc.hInstance,NULL);
 if(!hwnd)return 11;
 DXGI_SWAP_CHAIN_DESC desc={0};desc.BufferDesc.Width=640;desc.BufferDesc.Height=480;desc.BufferDesc.Format=DXGI_FORMAT_R8G8B8A8_UNORM;desc.SampleDesc.Count=1;desc.BufferUsage=DXGI_USAGE_RENDER_TARGET_OUTPUT;desc.BufferCount=1;desc.OutputWindow=hwnd;desc.Windowed=TRUE;
 ID3D11Device *device=NULL;ID3D11DeviceContext *ctx=NULL;IDXGISwapChain *swap=NULL;ID3D11Texture2D *back=NULL;ID3D11RenderTargetView *rt=NULL;
 D3D_FEATURE_LEVEL levels[]={D3D_FEATURE_LEVEL_11_0,D3D_FEATURE_LEVEL_10_1,D3D_FEATURE_LEVEL_10_0,D3D_FEATURE_LEVEL_9_3},actual;
 HRESULT hr=D3D11CreateDeviceAndSwapChain(NULL,D3D_DRIVER_TYPE_HARDWARE,NULL,0,levels,4,D3D11_SDK_VERSION,&desc,&swap,&device,&actual,&ctx);
 if(FAILED(hr)){printf("hardware device failure 0x%08lx\n",(unsigned long)hr);return 21;}printf("D3D feature level 0x%x\n",(unsigned)actual);
 if(FAILED(IDXGISwapChain_GetBuffer(swap,0,&IID_ID3D11Texture2D,(void**)&back)))return 22;
 if(FAILED(ID3D11Device_CreateRenderTargetView(device,(ID3D11Resource*)back,NULL,&rt)))return 23;
 for(int i=0;i<12;i++){
  FLOAT color[]={0.1f,0.7f,0.2f,1.0f};ID3D11DeviceContext_ClearRenderTargetView(ctx,rt,color);
  if(FAILED(IDXGISwapChain_Present(swap,0,0)))return 24;
  MSG msg;while(PeekMessageW(&msg,NULL,0,0,PM_REMOVE)){TranslateMessage(&msg);DispatchMessageW(&msg);}Sleep(40);
 }
 ID3D11RenderTargetView_Release(rt);ID3D11Texture2D_Release(back);IDXGISwapChain_Release(swap);ID3D11DeviceContext_Release(ctx);ID3D11Device_Release(device);DestroyWindow(hwnd);
 return 37;
}