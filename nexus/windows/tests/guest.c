#include <windows.h>
#include <string.h>
int main(void) {
    char b[16]={0}; DWORD n=0;
    HANDLE f=CreateFileW(L"C:\\Nexus\\game\\payload.txt",GENERIC_READ,FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,NULL);
    if(f==INVALID_HANDLE_VALUE)return 11;
    BOOL ok=ReadFile(f,b,sizeof b,&n,NULL);CloseHandle(f);
    if(!ok||n!=8||memcmp(b,"NEXUS-OK",8))return 12;
    WCHAR path[MAX_PATH];DWORD size=GetCurrentDirectoryW(MAX_PATH,path);
    if(!size||size>=MAX_PATH||_wcsicmp(path,L"C:\\Nexus\\game"))return 13;
    return 37;
}